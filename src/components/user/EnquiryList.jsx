import { useState } from 'react';
import { deleteEnquiry, deleteMany, openEnquiryDocument } from '../../lib/data';
import { inr } from '../../utils/formatters';
import { Empty } from '../common/Empty';
import { ListSearch, useListSearch } from '../common/ListSearch';

export function EnquiryList({ list, db, empty, canDelete = false, refreshDb, toast }) {
  const [openingId, setOpeningId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [error, setError] = useState('');
  const search = useListSearch(list, (enquiry) => {
    const plan = db.plans.find((item) => item.id === enquiry.planId);
    const bank = db.banks.find((item) => item.id === enquiry.bankId);
    return [
      enquiry.name,
      enquiry.phone,
      enquiry.amount,
      enquiry.date,
      plan?.name,
      bank?.name,
    ].join(' ');
  });
  if (!list.length) {
    return (
      <div className="stack">
        {error && <p className="err" role="alert">{error}</p>}
        <Empty>{empty}</Empty>
      </div>
    );
  }

  const openDocument = async (enquiry) => {
    setOpeningId(enquiry.id);
    setError('');
    try {
      await openEnquiryDocument(enquiry.aadhaarPath);
    } catch (openError) {
      setError(`Could not open identity document: ${openError.message}`);
    } finally {
      setOpeningId(null);
    }
  };

  const removeEnquiry = async (enquiry) => {
    if (!window.confirm('Delete this enquiry and its uploaded identity document?')) return;
    setDeletingId(enquiry.id);
    setError('');
    try {
      await deleteEnquiry(enquiry);
    } catch (deleteError) {
      setError(`Could not delete enquiry: ${deleteError.message}`);
      setDeletingId(null);
      return;
    }

    toast('Enquiry deleted');
    try {
      await refreshDb();
    } catch (refreshError) {
      setError(`Enquiry deleted, but the list could not be refreshed: ${refreshError.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const removeAllEnquiries = async () => {
    if (!window.confirm(
      `Permanently delete all ${list.length} enquiries in this list, including items hidden by search, and their uploaded identity documents? This cannot be undone.`
    )) return;
    setDeletingAll(true);
    setError('');
    try {
      const result = await deleteMany(list, deleteEnquiry);
      let refreshError = '';
      if (result.deleted) {
        try {
          await refreshDb();
        } catch (loadError) {
          refreshError = ` The list could not be refreshed: ${loadError.message}`;
        }
      }

      if (result.failures.length || refreshError) {
        const failureMessage = result.failures.length
          ? ` ${result.failures.length} failed. First error: ${result.failures[0]}`
          : '';
        setError(`Deleted ${result.deleted} of ${list.length} enquiries.${failureMessage}${refreshError}`);
      } else {
        toast(`${result.deleted} enquiries and documents deleted`);
      }
    } catch (deleteError) {
      setError(`Could not delete enquiries: ${deleteError.message}`);
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="stack">
      {error && <p className="err" role="alert">{error}</p>}
      <ListSearch
        label="Search enquiries"
        placeholder="Name, phone, bank or plan"
        search={search}
      />
      {canDelete && (
        <div>
          <button
            type="button"
            className="btn bad"
            disabled={deletingAll || Boolean(deletingId) || Boolean(openingId)}
            onClick={removeAllEnquiries}
          >
            {deletingAll ? 'Deleting all…' : 'Clear all'}
          </button>
        </div>
      )}
      {search.filteredItems.length ? search.filteredItems.map((enquiry) => {
        const plan = db.plans.find((item) => item.id === enquiry.planId);
        const bank = db.banks.find((item) => item.id === enquiry.bankId);
        return (
          <div className="card stack" key={enquiry.id}>
            <div className="row">
              <h3>{plan ? plan.name : 'FD plan'} · {bank ? bank.name : 'Bank'}</h3>
              <span className="mut">{enquiry.date}</span>
            </div>
            <div>{enquiry.name} · {enquiry.phone}</div>
            <div className="mut">{inr(enquiry.amount)} · bank code {bank ? bank.code : ''}</div>
            <div className="row" style={{ justifyContent: 'flex-start' }}>
              <button
                type="button"
                className="btn ghost"
                disabled={deletingAll || openingId === enquiry.id || deletingId === enquiry.id}
                onClick={() => openDocument(enquiry)}
              >
                {openingId === enquiry.id ? 'Opening…' : 'View identity document'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  className="btn bad"
                  disabled={deletingAll || Boolean(deletingId) || openingId === enquiry.id}
                  onClick={() => removeEnquiry(enquiry)}
                >
                  {deletingId === enquiry.id ? 'Deleting…' : 'Delete enquiry'}
                </button>
              )}
            </div>
          </div>
        );
      }) : <Empty>No matching enquiries. Use Clear search to show every enquiry.</Empty>}
    </div>
  );
}
