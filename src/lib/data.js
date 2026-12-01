import { requireSupabase } from './supabase';

export const emptyDb = { banks: [], plans: [], users: [], enq: [], adReq: [] };

function throwOnError(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function getSignedUrlOrNull(client, bucket, path) {
  const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 3600);
  if (error) {
    if (error.message?.toLowerCase().includes('object not found')) {
      console.warn(`Storage object is missing from "${bucket}": ${path}`);
      return null;
    }
    throw error;
  }
  return data.signedUrl;
}

export async function deleteMany(items, deleteItem) {
  let deleted = 0;
  const failures = [];

  for (const item of items) {
    try {
      await deleteItem(item);
      deleted += 1;
    } catch (error) {
      failures.push(
        error && typeof error.message === 'string' ? error.message : String(error)
      );
    }
  }

  return { deleted, failures };
}

async function throwFunctionError(error) {
  const response = error.context;
  if (response instanceof Response) {
    const text = await response.clone().text();
    if (text) {
      let body;
      try {
        body = JSON.parse(text);
      } catch (parseError) {
        if (parseError instanceof SyntaxError) throw new Error(text);
        throw parseError;
      }
      if (typeof body?.error === 'string') throw new Error(body.error);
      if (typeof body?.message === 'string') throw new Error(body.message);
    }
  }
  throw error;
}

export async function getSessionContext(user) {
  const client = requireSupabase();
  const profile = throwOnError(
    await client.from('profiles').select('id, role, full_name').eq('id', user.id).single()
  );
  const session = {
    role: profile.role,
    userId: user.id,
    name: user.user_metadata?.full_name || profile.full_name || user.email,
    email: user.email,
  };
  if (profile.role === 'bank') {
    const bank = throwOnError(
      await client.from('banks').select('id').eq('owner_user_id', user.id).single()
    );
    session.bankId = bank.id;
  }
  return session;
}

export async function updateProfileName(fullName) {
  const { error } = await requireSupabase().auth.updateUser({
    data: { full_name: fullName.trim() },
  });
  if (error) throw error;
}

export async function loadDb(role) {
  const client = requireSupabase();
  const results = await Promise.all([
    client.from('banks').select('id, name, code, owner_user_id').order('name'),
    client.from('fd_plans').select('id, bank_id, name, rate, tenure_months, min_deposit, status').order('created_at', { ascending: false }),
    client.from('ad_requests').select('id, bank_id, fd_plan_id, headline, budget, duration_days, message, status, payment_proof_path, created_at').order('created_at', { ascending: false }),
    client.from('enquiries').select('id, plan_id, bank_id, user_id, full_name, phone, amount, aadhaar_path, created_at').order('created_at', { ascending: false }),
    client.from('ad_request_media').select('id, ad_request_id, storage_path, media_type, content_type').order('created_at'),
  ]);
  const [banks, plans, ads, enquiries, adMedia] = results.map(throwOnError);
  const adMediaByRequest = new Map();
  for (const media of adMedia) {
    const requestMedia = adMediaByRequest.get(media.ad_request_id) || [];
    requestMedia.push(media);
    adMediaByRequest.set(media.ad_request_id, requestMedia);
  }

  const adRequests = await Promise.all(ads.map(async (ad) => {
    const creative = (await Promise.all((adMediaByRequest.get(ad.id) || []).map(async (media) => {
      const url = await getSignedUrlOrNull(client, 'ad-creatives', media.storage_path);
      return {
        id: media.id,
        type: media.media_type,
        contentType: media.content_type,
        url,
      };
    })));
    let paymentProofUrl = null;
    if (ad.payment_proof_path && role !== 'user') {
      paymentProofUrl = await getSignedUrlOrNull(client, 'ad-payment-proofs', ad.payment_proof_path);
    }

    return {
      id: ad.id,
      bankId: ad.bank_id,
      planId: ad.fd_plan_id,
      headline: ad.headline,
      budget: Number(ad.budget),
      days: ad.duration_days,
      message: ad.message,
      status: ad.status,
      paymentProofUrl,
      creative,
      date: new Date(ad.created_at).toLocaleDateString('en-IN'),
    };
  }));

  let bankEmails = new Map();
  if (role === 'admin') {
    const profiles = throwOnError(
      await client.from('profiles').select('id, email').eq('role', 'bank')
    );
    bankEmails = new Map(profiles.map((profile) => [profile.id, profile.email]));
  }

  return {
    banks: banks.map((bank) => ({
      id: bank.id,
      name: bank.name,
      code: bank.code,
      email: bankEmails.get(bank.owner_user_id) || '',
    })),
    plans: plans.map((plan) => ({
      id: plan.id,
      bankId: plan.bank_id,
      name: plan.name,
      rate: Number(plan.rate),
      tenure: plan.tenure_months,
      min: Number(plan.min_deposit),
      status: plan.status,
    })),
    users: [],
    adReq: adRequests,
    enq: enquiries.map((enquiry) => ({
      id: enquiry.id,
      planId: enquiry.plan_id,
      bankId: enquiry.bank_id,
      userId: enquiry.user_id,
      name: enquiry.full_name,
      phone: enquiry.phone,
      amount: Number(enquiry.amount),
      aadhaarPath: enquiry.aadhaar_path,
      date: new Date(enquiry.created_at).toLocaleDateString('en-IN'),
    })),
  };
}

export async function registerBank(bank) {
  const client = requireSupabase();
  const result = await client.functions.invoke('admin-manage-bank', {
    body: {
      action: 'create',
      name: bank.name.trim(),
      code: bank.code.trim().toUpperCase(),
      email: bank.email.trim().toLowerCase(),
      password: bank.pass,
    },
  });
  if (result.error) await throwFunctionError(result.error);
}

export async function deleteBank(bankId) {
  const client = requireSupabase();
  const ads = throwOnError(
    await client.from('ad_requests').select('id, payment_proof_path').eq('bank_id', bankId)
  );
  const adIds = ads.map((ad) => ad.id);
  const media = adIds.length
    ? throwOnError(await client.from('ad_request_media').select('storage_path').in('ad_request_id', adIds))
    : [];
  const result = await client.functions.invoke('admin-manage-bank', {
    body: { action: 'delete', bankId },
  });
  if (result.error) await throwFunctionError(result.error);

  const proofPaths = ads.flatMap((ad) => ad.payment_proof_path ? [ad.payment_proof_path] : []);
  const cleanupResults = await Promise.all([
    ...(proofPaths.length
      ? [client.storage.from('ad-payment-proofs').remove(proofPaths)]
      : []),
    ...(media.length
      ? [client.storage.from('ad-creatives').remove(media.map((item) => item.storage_path))]
      : []),
  ]);
  const cleanupErrors = cleanupResults.filter((cleanup) => cleanup.error).map((cleanup) => cleanup.error.message);
  if (cleanupErrors.length) {
    throw new Error(`The bank was deleted, but advertisement file cleanup failed: ${cleanupErrors.join('; ')}`);
  }
}

export async function createPlan(bankId, plan) {
  const client = requireSupabase();
  throwOnError(await client.from('fd_plans').insert({
    bank_id: bankId,
    name: plan.name.trim(),
    rate: Number(plan.rate),
    tenure_months: Number(plan.tenure),
    min_deposit: Number(plan.min),
    status: 'pending',
  }));
}

export async function deletePlan(planId) {
  const client = requireSupabase();
  throwOnError(await client.from('fd_plans').delete().eq('id', planId).select('id').single());
}

export async function deleteAdRequest(requestId) {
  const client = requireSupabase();
  const ad = throwOnError(
    await client.from('ad_requests').select('payment_proof_path').eq('id', requestId).single()
  );
  const media = throwOnError(
    await client.from('ad_request_media').select('storage_path').eq('ad_request_id', requestId)
  );
  throwOnError(await client.from('ad_requests').delete().eq('id', requestId).select('id').single());

  const cleanupResults = await Promise.all([
    ...(ad.payment_proof_path
      ? [client.storage.from('ad-payment-proofs').remove([ad.payment_proof_path])]
      : []),
    ...(media.length
      ? [client.storage.from('ad-creatives').remove(media.map((item) => item.storage_path))]
      : []),
  ]);
  const cleanupErrors = cleanupResults.filter((result) => result.error).map((result) => result.error.message);
  if (cleanupErrors.length) {
    throw new Error(`The ad request was deleted, but uploaded file cleanup failed: ${cleanupErrors.join('; ')}`);
  }
}

export async function setPlanStatus(planId, status) {
  if (status !== 'approved' && status !== 'rejected') {
    throw new Error('Invalid FD plan decision.');
  }
  const client = requireSupabase();
  throwOnError(
    await client.from('fd_plans').update({ status }).eq('id', planId).select('id').single()
  );
}

export async function getAdPaymentQrUrl() {
  const client = requireSupabase();
  const listing = await client.storage.from('ad-payment-qr').list('', { search: 'current-qr' });
  if (listing.error) throw listing.error;
  if (!listing.data.some((file) => file.name === 'current-qr')) return null;

  const result = await client.storage.from('ad-payment-qr').createSignedUrl('current-qr', 3600);
  if (result.error) throw result.error;
  return result.data.signedUrl;
}

export async function uploadAdPaymentQr(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Upload the payment QR as a JPG, PNG, or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('The payment QR image must be 5 MB or smaller.');
  }

  const client = requireSupabase();
  const result = await client.storage.from('ad-payment-qr').upload('current-qr', file, {
    upsert: true,
    contentType: file.type,
    cacheControl: '0',
  });
  if (result.error) throw result.error;
}

export async function createAdRequest(bankId, request) {
  const client = requireSupabase();
  const paymentProof = request.paymentProof;
  const mediaFiles = request.mediaFiles || [];
  if (!paymentProof) throw new Error('Upload a screenshot of the successful payment.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(paymentProof.type)) {
    throw new Error('Payment proof must be a JPG, PNG, or WebP image.');
  }
  if (paymentProof.size > 8 * 1024 * 1024) {
    throw new Error('The payment screenshot must be 8 MB or smaller.');
  }
  if (mediaFiles.length > 5) throw new Error('Upload up to 5 ad images or videos.');
  if (mediaFiles.some((file) => ![
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
  ].includes(file.type))) {
    throw new Error('Ad media must be JPG, PNG, WebP, MP4, or WebM files.');
  }
  if (mediaFiles.some((file) => file.size > 25 * 1024 * 1024)) {
    throw new Error('Each ad image or video must be 25 MB or smaller.');
  }

  const requestId = crypto.randomUUID();
  const safeFileName = (file) => file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const proofPath = `${bankId}/${requestId}/payment-${safeFileName(paymentProof)}`;
  const uploadedPaths = [];
  let requestCreated = false;

  try {
    const proofUpload = await client.storage.from('ad-payment-proofs').upload(proofPath, paymentProof, {
      upsert: false,
      contentType: paymentProof.type,
    });
    if (proofUpload.error) throw proofUpload.error;
    uploadedPaths.push(['ad-payment-proofs', proofPath]);

    const uploadedMedia = [];
    for (const [index, file] of mediaFiles.entries()) {
      const path = `${bankId}/${requestId}/${index}-${safeFileName(file)}`;
      const upload = await client.storage.from('ad-creatives').upload(path, file, {
        upsert: false,
        contentType: file.type,
      });
      if (upload.error) throw upload.error;
      uploadedPaths.push(['ad-creatives', path]);
      uploadedMedia.push({
        ad_request_id: requestId,
        storage_path: path,
        media_type: file.type.startsWith('video/') ? 'video' : 'image',
        content_type: file.type,
      });
    }

    const insertRequest = await client.from('ad_requests').insert({
      id: requestId,
      bank_id: bankId,
      fd_plan_id: request.planId,
      headline: request.headline.trim(),
      budget: Number(request.budget),
      duration_days: Number(request.days),
      message: request.message.trim(),
      payment_proof_path: proofPath,
    });
    if (insertRequest.error) throw insertRequest.error;
    requestCreated = true;

    if (uploadedMedia.length) {
      const insertMedia = await client.from('ad_request_media').insert(uploadedMedia);
      if (insertMedia.error) throw insertMedia.error;
    }
  } catch (error) {
    const rollbackErrors = [];
    if (requestCreated) {
      const rollback = await client.from('ad_requests').delete().eq('id', requestId);
      if (rollback.error) rollbackErrors.push(`request rollback failed: ${rollback.error.message}`);
    }
    for (const [bucket, path] of uploadedPaths) {
      const cleanup = await client.storage.from(bucket).remove([path]);
      if (cleanup.error) rollbackErrors.push(`file cleanup failed: ${cleanup.error.message}`);
    }
    if (rollbackErrors.length) {
      throw new Error(`${error.message}; ${rollbackErrors.join('; ')}`);
    }
    throw error;
  }
}

export async function setAdStatus(requestId, status) {
  const client = requireSupabase();
  throwOnError(await client.from('ad_requests').update({ status }).eq('id', requestId));
}

export async function createEnquiry(enquiry, userId) {
  const client = requireSupabase();
  const id = crypto.randomUUID();
  const file = enquiry.file;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${userId}/${id}/${safeName}`;

  const upload = await client.storage.from('aadhaar-cards').upload(path, file, {
    upsert: false,
    contentType: file.type,
  });
  if (upload.error) throw upload.error;

  const insert = await client.from('enquiries').insert({
    id,
    plan_id: enquiry.planId,
    bank_id: enquiry.bankId,
    user_id: userId,
    full_name: enquiry.name.trim(),
    phone: `+91${enquiry.phone}`,
    amount: Number(enquiry.amount),
    aadhaar_path: path,
  });
  if (insert.error) {
    const cleanup = await client.storage.from('aadhaar-cards').remove([path]);
    if (cleanup.error) {
      throw new Error(`${insert.error.message}; uploaded document cleanup failed: ${cleanup.error.message}`);
    }
    throw insert.error;
  }
}

export async function deleteEnquiry(enquiry) {
  const client = requireSupabase();
  const storageResult = await client.storage.from('aadhaar-cards').remove([enquiry.aadhaarPath]);
  if (storageResult.error) throw storageResult.error;

  const deleteResult = await client
    .from('enquiries')
    .delete()
    .eq('id', enquiry.id)
    .select('id')
    .single();
  if (deleteResult.error) {
    throw new Error(`Identity document was removed, but the enquiry could not be deleted: ${deleteResult.error.message}`);
  }
}

export async function openEnquiryDocument(path) {
  const client = requireSupabase();
  const documentWindow = window.open('about:blank', '_blank');
  if (!documentWindow) throw new Error('Allow pop-ups to view the private document.');
  documentWindow.opener = null;
  try {
    const result = await client.storage.from('aadhaar-cards').createSignedUrl(path, 60);
    if (result.error) throw result.error;
    documentWindow.location.href = result.data.signedUrl;
  } catch (error) {
    documentWindow.close();
    throw error;
  }
}
