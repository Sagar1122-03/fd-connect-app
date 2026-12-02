import { useState } from 'react';
import { deleteEnquiry, deleteMany, openEnquiryDocument } from '../../lib/data';
import { inr } from '../../utils/formatters';
import { Empty } from '../common/Empty';
import { ListSearch, useListSearch } from '../common/ListSearch';

export function EnquiryList({ list, db, empty, canDelete = false, refreshDb, toast }) {
  const [openingId, setOpeningId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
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
  const selectedEnquiries = list.filter((enquiry) => selectedIds.includes(enquiry.id));
  const visibleItems = search.filteredItems;
  const allVisibleSelected = visibleItems.length > 0
    && visibleItems.every((enquiry) => selectedIds.includes(enquiry.id));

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
    const documentText = enquiry.aadhaarPath ? ' and its uploaded identity document' : '';
    if (!window.confirm(`Delete this enquiry${documentText}?`)) return;
    setDeletingId(enquiry.id);
    setError('');
    try {
      await deleteEnquiry(enquiry);
      setSelectedIds((current) => current.filter((id) => id !== enquiry.id));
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
      `Permanently delete all ${list.length} enquiries in this list, including items hidden by search${list.some((item) => item.aadhaarPath) ? ' and any uploaded identity documents' : ''}? This cannot be undone.`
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
      setSelectedIds(result.failedItems.map((item) => item.id));

      if (result.failures.length || refreshError) {
        const failureMessage = result.failures.length
          ? ` ${result.failures.length} failed. First error: ${result.failures[0]}`
          : '';
        setError(`Deleted ${result.deleted} of ${list.length} enquiries.${failureMessage}${refreshError}`);
      } else {
        toast(`${result.deleted} enquiries deleted`);
      }
    } catch (deleteError) {
      setError(`Could not delete enquiries: ${deleteError.message}`);
    } finally {
      setDeletingAll(false);
    }
  };

  const removeSelectedEnquiries = async () => {
    if (!selectedEnquiries.length) return;
    const hasDocuments = selectedEnquiries.some((item) => item.aadhaarPath);
    if (!window.confirm(
      `Permanently delete ${selectedEnquiries.length} selected enquiries${hasDocuments ? ' and any uploaded identity documents' : ''}? This cannot be undone.`
    )) return;

    setDeletingSelected(true);
    setError('');
    try {
      const result = await deleteMany(selectedEnquiries, deleteEnquiry);
      let refreshError = '';
      if (result.deleted) {
        try {
          await refreshDb();
        } catch (loadError) {
          refreshError = ` The list could not be refreshed: ${loadError.message}`;
        }
      }
      setSelectedIds(result.failedItems.map((item) => item.id));

      if (result.failures.length || refreshError) {
        const failureMessage = result.failures.length
          ? ` ${result.failures.length} failed. First error: ${result.failures[0]}`
          : '';
        setError(`Deleted ${result.deleted} of ${selectedEnquiries.length} selected enquiries.${failureMessage}${refreshError}`);
      } else {
        toast(`${result.deleted} selected enquiries deleted`);
      }
    } catch (deleteError) {
      setError(`Could not delete selected enquiries: ${deleteError.message}`);
    } finally {
      setDeletingSelected(false);
    }
  };

  const toggleVisibleSelection = (checked) => {
    const visibleIds = new Set(visibleItems.map((item) => item.id));
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id)));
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
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <label className="enquiry-select">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              disabled={deletingAll || deletingSelected || Boolean(deletingId)}
              onChange={(event) => toggleVisibleSelection(event.target.checked)}
            />
            Select visible ({visibleItems.length})
          </label>
          <button
            type="button"
            className="btn bad"
            disabled={deletingAll || deletingSelected || Boolean(deletingId) || Boolean(openingId) || !selectedEnquiries.length}
            onClick={removeSelectedEnquiries}
          >
            {deletingSelected ? 'Deleting selected…' : `Delete selected (${selectedEnquiries.length})`}
          </button>
          <button
            type="button"
            className="btn bad"
            disabled={deletingAll || deletingSelected || Boolean(deletingId) || Boolean(openingId)}
            onClick={removeAllEnquiries}
          >
            {deletingAll ? 'Deleting all…' : 'Clear all'}
          </button>
        </div>
      )}
      {visibleItems.length ? visibleItems.map((enquiry) => {
        const plan = db.plans.find((item) => item.id === enquiry.planId);
        const bank = db.banks.find((item) => item.id === enquiry.bankId);
        return (
          <div className="card stack" key={enquiry.id}>
            <div className="row">
              {canDelete && (
                <label className="enquiry-select">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(enquiry.id)}
                    disabled={deletingAll || deletingSelected || Boolean(deletingId)}
                    onChange={() => setSelectedIds((current) => current.includes(enquiry.id)
                      ? current.filter((id) => id !== enquiry.id)
                      : [...current, enquiry.id])}
                  />
                  Select
                </label>
              )}
              <h3>{plan ? plan.name : 'FD plan'} · {bank ? bank.name : 'Bank'}</h3>
              <span className="mut">{enquiry.date}</span>
            </div>
            <div>{enquiry.name} · {enquiry.phone}</div>
            <div className="mut">{inr(enquiry.amount)} · bank code {bank ? bank.code : ''}</div>
            <div className="row" style={{ justifyContent: 'flex-start' }}>
              {enquiry.aadhaarPath ? (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={deletingAll || deletingSelected || openingId === enquiry.id || deletingId === enquiry.id}
                  onClick={() => openDocument(enquiry)}
                >
                  {openingId === enquiry.id ? 'Opening…' : 'View identity document'}
                </button>
              ) : (
                <span className="mut">No identity document attached</span>
              )}
              {canDelete && (
                <button
                  type="button"
                  className="btn bad"
                  disabled={deletingAll || deletingSelected || Boolean(deletingId) || openingId === enquiry.id}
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
