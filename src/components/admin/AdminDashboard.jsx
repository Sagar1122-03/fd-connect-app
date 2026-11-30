import { useEffect, useState } from 'react';
import { deleteAdRequest, deleteBank, deleteMany, deletePlan, getAdPaymentQrUrl, registerBank, setAdStatus, setPlanStatus, uploadAdPaymentQr } from '../../lib/data';
import { inr } from '../../utils/formatters';
import { AdCreative } from '../common/AdCreative';
import { Empty } from '../common/Empty';
import { Field } from '../common/Field';
import { ListSearch, useListSearch } from '../common/ListSearch';
import { Profile } from '../common/Profile';
import { Shell } from '../common/Shell';
import { StatusTag } from '../common/StatusTag';
import { EnquiryList } from '../user/EnquiryList';

export function AdminDashboard({ db, refreshDb, sess, toast }) {
  const [tab, setTab] = useState('banks');
  const [paymentQrUrl, setPaymentQrUrl] = useState(null);
  const [paymentQrFile, setPaymentQrFile] = useState(null);
  const [paymentQrBusy, setPaymentQrBusy] = useState(false);
  const [paymentQrError, setPaymentQrError] = useState('');
  const [b, setB] = useState({ name: '', code: '', email: '', pass: '' });
  const [busy, setBusy] = useState(false);
  const [selectedPlanIds, setSelectedPlanIds] = useState([]);
  const [deletingAllBanks, setDeletingAllBanks] = useState(false);
  const [deletingAllAds, setDeletingAllAds] = useState(false);
  const [deletingPlans, setDeletingPlans] = useState(false);
  const [bankDeleteError, setBankDeleteError] = useState('');
  const [adDeleteError, setAdDeleteError] = useState('');
  const [planDeleteError, setPlanDeleteError] = useState('');
  const bankSearch = useListSearch(db.banks, (bank) => [bank.name, bank.code, bank.email].join(' '));
  const planSearch = useListSearch(db.plans, (plan) => [
    plan.name,
    plan.rate,
    plan.tenure,
    plan.min,
    plan.status,
    db.banks.find((bank) => bank.id === plan.bankId)?.name,
  ].join(' '));
  const adSearch = useListSearch(db.adReq, (request) => [
    request.headline,
    request.message,
    request.budget,
    request.days,
    request.status,
    db.banks.find((bank) => bank.id === request.bankId)?.name,
    db.plans.find((plan) => plan.id === request.planId)?.name,
  ].join(' '));
  const visiblePlanIds = planSearch.filteredItems.map((plan) => plan.id);
  const selectedPlans = db.plans.filter((plan) => selectedPlanIds.includes(plan.id));
  const allVisiblePlansSelected = visiblePlanIds.length > 0
    && visiblePlanIds.every((id) => selectedPlanIds.includes(id));

  useEffect(() => {
    const planIds = new Set(db.plans.map((plan) => plan.id));
    setSelectedPlanIds((selected) => {
      const current = selected.filter((id) => planIds.has(id));
      return current.length === selected.length ? selected : current;
    });
  }, [db.plans]);

  useEffect(() => {
    let active = true;
    getAdPaymentQrUrl()
      .then((url) => {
        if (active) setPaymentQrUrl(url);
      })
      .catch((error) => {
        if (active) setPaymentQrError(`Could not load the payment QR: ${error.message}`);
      });
    return () => {
      active = false;
    };
  }, []);

  const clearAllItems = async (items, deleteItem, label, setDeleting, setDeleteError, confirmation) => {
    if (!window.confirm(confirmation)) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const result = await deleteMany(items, deleteItem);
      let refreshError = '';
      if (result.deleted) {
        try {
          await refreshDb();
        } catch (error) {
          refreshError = ` The list could not be refreshed: ${error.message}`;
        }
      }

      if (result.failures.length || refreshError) {
        const failureMessage = result.failures.length
          ? ` ${result.failures.length} failed. First error: ${result.failures[0]}`
          : '';
        setDeleteError(`Deleted ${result.deleted} ${label}.${failureMessage}${refreshError}`);
      } else {
        toast(`${result.deleted} ${label} deleted`);
      }
    } catch (error) {
      setDeleteError(`Could not delete ${label}: ${error.message}`);
    } finally {
      setDeleting(false);
    }
  };

  const add = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await registerBank(b);
      setB({ name: '', code: '', email: '', pass: '' });
      await refreshDb();
      toast('Bank registered');
    } catch (error) {
      toast(`Could not register bank: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (bank) => {
    if (!window.confirm(`Delete ${bank.name} and its FD plans?`)) return;
    try {
      await deleteBank(bank.id);
      await refreshDb();
      toast('Bank deleted');
    } catch (error) {
      toast(`Could not delete bank: ${error.message}`);
    }
  };

  const decide = async (request, status) => {
    if (status === 'approved' && !request.paymentProofUrl) {
      toast('This request has no payment screenshot. It cannot be approved.');
      return;
    }
    try {
      await setAdStatus(request.id, status);
      await refreshDb();
      toast(status === 'approved' ? 'Ad is now live for users' : 'Ad request rejected');
    } catch (error) {
      toast(`Could not update ad request: ${error.message}`);
    }
  };

  const savePaymentQr = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!paymentQrFile) {
      setPaymentQrError('Choose a payment QR image to upload.');
      return;
    }
    setPaymentQrBusy(true);
    setPaymentQrError('');
    try {
      await uploadAdPaymentQr(paymentQrFile);
      const url = await getAdPaymentQrUrl();
      if (!url) throw new Error('The uploaded QR image could not be found.');
      setPaymentQrUrl(url);
      setPaymentQrFile(null);
      form.reset();
      toast('Advertisement payment QR updated');
    } catch (error) {
      setPaymentQrError(`Could not update the payment QR: ${error.message}`);
    } finally {
      setPaymentQrBusy(false);
    }
  };

  const decidePlan = async (plan, status) => {
    try {
      await setPlanStatus(plan.id, status);
      await refreshDb();
      toast(status === 'approved' ? 'FD plan approved and published' : 'FD plan rejected');
    } catch (error) {
      toast(`Could not update FD plan: ${error.message}`);
    }
  };

  const pendingPlans = db.plans.filter((plan) => plan.status === 'pending').length;
  const pending = db.adReq.filter((ad) => ad.status === 'pending').length;

  return (
    <Shell
      tabs={[
        ['banks', 'Banks'],
        ['plans', `FD plan requests${pendingPlans ? ` (${pendingPlans})` : ''}`],
        ['ads', `Ad requests${pending ? ` (${pending})` : ''}`],
        ['enq', `User enquiries (${db.enq.length})`],
        ['profile', 'My Profile'],
      ]}
      tab={tab}
      setTab={setTab}
    >
      {tab === 'banks' && (
        <>
          <h2>Register a bank</h2>
          <form className="card stack" onSubmit={add}>
            <Field label="Bank name">
              <input required value={b.name} onChange={(event) => setB({ ...b, name: event.target.value })} />
            </Field>
            <div className="two">
              <Field label="Bank code">
                <input required value={b.code} onChange={(event) => setB({ ...b, code: event.target.value })} />
              </Field>
              <Field label="Login email">
                <input required type="email" value={b.email} onChange={(event) => setB({ ...b, email: event.target.value })} />
              </Field>
            </div>
            <Field label="Temporary password">
              <input
                type="password"
                required
                minLength="8"
                autoComplete="new-password"
                value={b.pass}
                onChange={(event) => setB({ ...b, pass: event.target.value })}
              />
            </Field>
            <button className="btn" disabled={busy}>{busy ? 'Registering…' : 'Register bank'}</button>
          </form>

          <h2>Registered banks</h2>
          {db.banks.length ? (
            <>
              <ListSearch
                label="Search banks"
                placeholder="Bank name, code or email"
                search={bankSearch}
              />
              <div className="grid">
                {bankSearch.filteredItems.map((bank) => (
                  <div className="card stack" key={bank.id}>
                    <div>
                      <h3>{bank.name}</h3>
                      <span className="mut">{bank.code} · {bank.email}</span>
                    </div>
                    <div className="mut">
                      {db.plans.filter((plan) => plan.bankId === bank.id).length} FD plans
                    </div>
                    <button
                      className="btn bad"
                      disabled={deletingAllBanks}
                      onClick={() => remove(bank)}
                    >
                      Delete bank
                    </button>
                  </div>
                ))}
              </div>
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  className="btn bad"
                  disabled={deletingAllBanks || busy}
                  onClick={() => clearAllItems(
                    db.banks,
                    (bank) => deleteBank(bank.id),
                    'banks',
                    setDeletingAllBanks,
                    setBankDeleteError,
                    `Permanently delete all ${db.banks.length} banks, including items hidden by search, their bank accounts, FD plans, ad requests, enquiries, and uploaded identity documents? This cannot be undone.`
                  )}
                >
                  {deletingAllBanks ? 'Deleting all…' : 'Clear all'}
                </button>
              </div>
              {bankDeleteError && <p className="err" role="alert">{bankDeleteError}</p>}
              {!bankSearch.filteredItems.length && (
                <Empty>No matching banks. Use Clear search to show every bank.</Empty>
              )}
            </>
          ) : <Empty>No banks registered.</Empty>}
        </>
      )}

      {tab === 'plans' && (
        <>
          <h2>FD plan submissions</h2>
          {db.plans.length ? (
            <>
              <ListSearch
                label="Search FD plan requests"
                placeholder="Plan, bank or status"
                search={planSearch}
              />
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={allVisiblePlansSelected}
                    disabled={!visiblePlanIds.length || deletingPlans}
                    onChange={(event) => {
                      setSelectedPlanIds((selected) => event.target.checked
                        ? Array.from(new Set([...selected, ...visiblePlanIds]))
                        : selected.filter((id) => !visiblePlanIds.includes(id)));
                    }}
                  />
                  <span>Select visible plans</span>
                </label>
                <button
                  type="button"
                  className="btn bad"
                  disabled={!selectedPlans.length || deletingPlans}
                  onClick={() => clearAllItems(
                    selectedPlans,
                    (plan) => deletePlan(plan.id),
                    `selected FD plan${selectedPlans.length === 1 ? '' : 's'}`,
                    setDeletingPlans,
                    setPlanDeleteError,
                    `Permanently delete ${selectedPlans.length} selected FD plan${selectedPlans.length === 1 ? '' : 's'}, including any selected plans hidden by the current search? Linked ad requests will also be deleted. Enquiries will remain but lose their plan link. This cannot be undone.`
                  )}
                >
                  {deletingPlans ? 'Deleting plans…' : `Delete selected (${selectedPlans.length})`}
                </button>
              </div>
              <div className="stack">
                {planSearch.filteredItems.map((plan) => {
                  const bank = db.banks.find((item) => item.id === plan.bankId);
                  return (
                    <div className="card stack" key={plan.id}>
                      <div className="row">
                        <div className="row" style={{ justifyContent: 'flex-start' }}>
                          <label className="consent">
                            <input
                              type="checkbox"
                              checked={selectedPlanIds.includes(plan.id)}
                              disabled={deletingPlans}
                              onChange={(event) => {
                                setSelectedPlanIds((selected) => event.target.checked
                                  ? [...selected, plan.id]
                                  : selected.filter((id) => id !== plan.id));
                              }}
                            />
                            <span>Select</span>
                          </label>
                          <h3>{plan.name}</h3>
                        </div>
                        <StatusTag s={plan.status} />
                      </div>
                      <div className="mut">
                        {bank ? bank.name : 'Bank'} · {plan.rate}% p.a. · {plan.tenure} months · minimum {inr(plan.min)}
                      </div>
                      {plan.status === 'pending' && (
                        <div className="row" style={{ justifyContent: 'flex-start' }}>
                          <button className="btn" disabled={deletingPlans} onClick={() => decidePlan(plan, 'approved')}>Approve</button>
                          <button className="btn bad" disabled={deletingPlans} onClick={() => decidePlan(plan, 'rejected')}>Reject</button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="btn bad"
                        disabled={deletingPlans}
                        onClick={() => clearAllItems(
                          [plan],
                          (selectedPlan) => deletePlan(selectedPlan.id),
                          'FD plan',
                          setDeletingPlans,
                          setPlanDeleteError,
                          `Permanently delete "${plan.name}" from ${bank ? bank.name : 'this bank'}? Linked ad requests will also be deleted. Enquiries will remain but lose their plan link. This cannot be undone.`
                        )}
                      >
                        Delete plan
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  className="btn bad"
                  disabled={deletingPlans}
                  onClick={() => clearAllItems(
                    db.plans,
                    (plan) => deletePlan(plan.id),
                    'FD plans',
                    setDeletingPlans,
                    setPlanDeleteError,
                    `Permanently delete all ${db.plans.length} FD plans, including items hidden by search? Any ad requests linked to these plans will also be deleted. Enquiries will remain but lose their plan link. This cannot be undone.`
                  )}
                >
                  {deletingPlans ? 'Deleting plans…' : 'Clear all'}
                </button>
              </div>
              {planDeleteError && <p className="err" role="alert">{planDeleteError}</p>}
              {!planSearch.filteredItems.length && (
                <Empty>No matching FD plans. Use Clear search to show every plan.</Empty>
              )}
            </>
          ) : <Empty>No FD plan requests yet.</Empty>}
        </>
      )}

      {tab === 'ads' && (
        <>
          <h2>Ad requests from banks</h2>
          <section className="card stack ad-payment-admin">
            <div>
              <h3>Advertisement payment QR</h3>
              <p className="mut">Banks must scan this QR and submit their successful payment screenshot before you can approve an ad request.</p>
            </div>
            {paymentQrUrl && (
              <img className="ad-payment-qr" src={paymentQrUrl} alt="Current advertisement payment QR" />
            )}
            <form className="stack" onSubmit={savePaymentQr}>
              <Field label="Upload or replace payment QR (JPG, PNG, or WebP; maximum 5 MB)">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  onChange={(event) => setPaymentQrFile(event.target.files?.[0] || null)}
                />
              </Field>
              {paymentQrError && <p className="err" role="alert">{paymentQrError}</p>}
              <button className="btn" disabled={paymentQrBusy}>
                {paymentQrBusy ? 'Uploading…' : paymentQrUrl ? 'Replace payment QR' : 'Save payment QR'}
              </button>
            </form>
          </section>
          {db.adReq.length ? (
            <>
              <ListSearch
                label="Search ad requests"
                placeholder="Headline, bank, plan or status"
                search={adSearch}
              />
              <div className="stack">
                {adSearch.filteredItems.map((request) => {
                  const bank = db.banks.find((item) => item.id === request.bankId);
                  const plan = db.plans.find((item) => item.id === request.planId);
                  return (
                    <div className="card stack" key={request.id}>
                      <div className="row">
                        <h3>{request.headline}</h3>
                        <StatusTag s={request.status} />
                      </div>
                      <div className="mut">
                        {bank ? bank.name : 'Bank'} · {plan ? plan.name : 'Plan'} · {inr(request.budget)} ·{' '}
                        {request.days} days · {request.date}
                      </div>
                      <p className="ad-request-message">{request.message}</p>
                      {request.paymentProofUrl ? (
                        <a className="ad-proof-link" href={request.paymentProofUrl} target="_blank" rel="noreferrer">
                          <img src={request.paymentProofUrl} alt="Uploaded payment proof" loading="lazy" />
                          Review payment screenshot
                        </a>
                      ) : (
                        <p className="err" role="alert">Payment screenshot is missing. This request cannot be approved.</p>
                      )}
                      <AdCreative creative={request.creative} />
                      {request.status === 'pending' && (
                        <div className="row" style={{ justifyContent: 'flex-start' }}>
                          <button
                            className="btn"
                            disabled={deletingAllAds || !request.paymentProofUrl}
                            onClick={() => decide(request, 'approved')}
                          >
                            Approve and publish
                          </button>
                          <button className="btn bad" disabled={deletingAllAds} onClick={() => decide(request, 'rejected')}>Reject</button>
                        </div>
                      )}
                      {request.status === 'approved' && (
                        <button className="btn bad" disabled={deletingAllAds} onClick={() => decide(request, 'rejected')}>Take ad down</button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  className="btn bad"
                  disabled={deletingAllAds}
                  onClick={() => clearAllItems(
                    db.adReq,
                    (request) => deleteAdRequest(request.id),
                    'ad requests',
                    setDeletingAllAds,
                    setAdDeleteError,
                    `Permanently delete all ${db.adReq.length} ad requests, including items hidden by search? This cannot be undone.`
                  )}
                >
                  {deletingAllAds ? 'Deleting all…' : 'Clear all'}
                </button>
              </div>
              {adDeleteError && <p className="err" role="alert">{adDeleteError}</p>}
              {!adSearch.filteredItems.length && (
                <Empty>No matching ad requests. Use Clear search to show every request.</Empty>
              )}
            </>
          ) : <Empty>No ad requests yet.</Empty>}
        </>
      )}

      {tab === 'enq' && (
        <>
          <h2>User enquiries</h2>
          <EnquiryList
            list={db.enq}
            db={db}
            empty="No user enquiries yet."
            canDelete
            refreshDb={refreshDb}
            toast={toast}
          />
        </>
      )}
      {tab === 'profile' && (
        <Profile session={sess} />
      )}
    </Shell>
  );
}
