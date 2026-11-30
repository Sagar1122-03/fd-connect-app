import { useState } from 'react';
import { createEnquiry } from '../../lib/data';
import { inr } from '../../utils/formatters';
import { AdCreative } from '../common/AdCreative';
import { Empty } from '../common/Empty';
import { ListSearch, useListSearch } from '../common/ListSearch';
import { Profile } from '../common/Profile';
import { Shell } from '../common/Shell';
import { EnquiryForm } from './EnquiryForm';
import { EnquiryList } from './EnquiryList';

export function UserDashboard({ db, refreshDb, sess, toast }) {
  const [tab, setTab] = useState('plans');
  const [pick, setPick] = useState(null);
  const plans = db.plans.filter((plan) => plan.status === 'approved');
  const ads = db.adReq.filter((ad) => ad.status === 'approved');
  const mine = db.enq.filter((enquiry) => enquiry.userId === sess.userId);
  const displayName = sess.name?.trim() || '';
  const firstName = displayName && !displayName.includes('@')
    ? displayName.split(/\s+/)[0]
    : 'there';
  const planSearch = useListSearch(plans, (plan) => {
    const bank = db.banks.find((item) => item.id === plan.bankId);
    return [plan.name, bank?.name, plan.rate, plan.tenure, plan.min].join(' ');
  }, { live: true });
  const adSearch = useListSearch(ads, (ad) => {
    const bank = db.banks.find((item) => item.id === ad.bankId);
    const plan = plans.find((item) => item.id === ad.planId);
    return [ad.headline, ad.message, bank?.name, plan?.name].join(' ');
  }, { live: true });

  const send = async (form) => {
    const bank = db.banks.find((item) => item.id === pick.bankId);
    if (!bank) throw new Error('The selected bank is no longer available.');
    await createEnquiry({
      ...form,
      planId: pick.id,
      bankId: bank.id,
    }, sess.userId);
    await refreshDb();
    setPick(null);
    setTab('mine');
    toast(`Enquiry sent to ${bank.name}`);
  };

  return (
    <div className="user-panel">
      <Shell
        tabs={[
          ['plans', 'FD plans'],
          ['mine', `My enquiries (${mine.length})`],
          ['profile', 'My Profile'],
        ]}
        tab={tab}
        setTab={setTab}
      >
        {tab === 'plans' ? (
          <>
            <section className="user-welcome">
              <div className="user-welcome__content">
                <p className="user-eyebrow">YOUR SAVINGS, MADE SIMPLER</p>
                <h1>Welcome back, {firstName}</h1>
                <p>
                  Compare trusted fixed-deposit plans, explore featured offers,
                  and find an option that works for you.
                </p>
                <span className="user-welcome__note">
                  Clear choices. Confident saving.
                </span>
              </div>
              <div className="user-welcome__visual" aria-hidden="true">
                <span className="user-welcome__orbit user-welcome__orbit--outer" />
                <span className="user-welcome__orbit user-welcome__orbit--inner" />
                <span className="user-welcome__monogram">FD</span>
                <span className="user-welcome__caption">
                  <strong>Plan with confidence</strong>
                  <small>Your next step starts here</small>
                </span>
              </div>
            </section>

            <section className="user-metrics" aria-label="Your FD Connect overview">
              <article className="user-metric">
                <span className="user-metric__icon" aria-hidden="true">01</span>
                <div>
                  <span className="user-metric__label">Available FD plans</span>
                  <strong>{plans.length}</strong>
                  <small>Ready to explore</small>
                </div>
              </article>
              <article className="user-metric">
                <span className="user-metric__icon user-metric__icon--gold" aria-hidden="true">02</span>
                <div>
                  <span className="user-metric__label">Featured offers</span>
                  <strong>{ads.length}</strong>
                  <small>Selected by our bank partners</small>
                </div>
              </article>
              <article className="user-metric">
                <span className="user-metric__icon user-metric__icon--blue" aria-hidden="true">03</span>
                <div>
                  <span className="user-metric__label">My enquiries</span>
                  <strong>{mine.length}</strong>
                  <small>Your conversations with banks</small>
                </div>
              </article>
            </section>

            {ads.length > 0 && (
              <section className="user-content-section">
                <div className="user-section-heading">
                  <div>
                    <p className="user-eyebrow">HANDPICKED FOR YOU</p>
                    <h2>Featured offers</h2>
                    <p>Discover current offers from our partner banks.</p>
                  </div>
                </div>
                <ListSearch
                  label="Search featured offers"
                  placeholder="Offer, bank or plan"
                  search={adSearch}
                  showClearSearch={false}
                />
                <div className="user-offers">
                  {adSearch.filteredItems.map((ad) => {
                    const bank = db.banks.find((item) => item.id === ad.bankId);
                    const plan = plans.find((item) => item.id === ad.planId);
                    return (
                      <article className="sponsored-ad" key={ad.id}>
                        <div className="sponsored-ad__header">
                          <div className="sponsored-ad__brand">
                            <span className="sponsored-ad__mark" aria-hidden="true">
                              {(bank?.name || 'FD').slice(0, 1).toUpperCase()}
                            </span>
                            <div>
                              <span className="sponsored-ad__eyebrow">Sponsored offer</span>
                              <strong>{bank ? bank.name : 'Featured bank'}</strong>
                            </div>
                          </div>
                          <span className="sponsored-ad__badge">Featured</span>
                        </div>
                        <div className="sponsored-ad__content">
                          <h3>{ad.headline}</h3>
                          <p>{ad.message}</p>
                        </div>
                        <AdCreative creative={ad.creative} />
                        {plan && (
                          <div className="sponsored-ad__details">
                            <div>
                              <span>Interest rate</span>
                              <strong>{plan.rate}% <small>p.a.</small></strong>
                            </div>
                            <div>
                              <span>Tenure</span>
                              <strong>{plan.tenure} <small>months</small></strong>
                            </div>
                            <div>
                              <span>Minimum deposit</span>
                              <strong>{inr(plan.min)}</strong>
                            </div>
                          </div>
                        )}
                        {plan && (
                          <div className="sponsored-ad__footer">
                            <span>Explore this fixed deposit offer</span>
                            <button type="button" className="sponsored-ad__button" onClick={() => setPick(plan)}>
                              Enquire now <span aria-hidden="true">→</span>
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                  {adSearch.filteredItems.length === 0 && (
                    <Empty>No matching featured offers. Change or erase the search text.</Empty>
                  )}
                </div>
              </section>
            )}

            <section className="user-content-section">
              <div className="user-section-heading user-section-heading--plans">
                <div>
                  <p className="user-eyebrow">COMPARE YOUR OPTIONS</p>
                  <h2>Find your fixed deposit</h2>
                  <p>Compare rates and terms from our partner banks.</p>
                </div>
                {plans.length > 0 && (
                  <ListSearch
                    label="Search FD plans"
                    placeholder="Plan, bank or interest rate"
                    search={planSearch}
                    showClearSearch={false}
                  />
                )}
              </div>
              <div className="user-plan-grid">
                {planSearch.filteredItems.map((plan) => {
                  const bank = db.banks.find((item) => item.id === plan.bankId);
                  return (
                    <article className="user-plan-card" key={plan.id}>
                      <div className="user-plan-card__heading">
                        <span className="user-plan-card__bank-mark" aria-hidden="true">
                          {(bank?.name || 'FD').slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <h3>{plan.name}</h3>
                          <p>{bank ? bank.name : 'Partner bank'}</p>
                        </div>
                        <span className="user-plan-card__tag">Available</span>
                      </div>
                      <div className="user-plan-card__rate">
                        <div>
                          <span>Interest rate</span>
                          <strong>{plan.rate}%</strong>
                        </div>
                        <span>per annum</span>
                      </div>
                      <div className="user-plan-card__details">
                        <div>
                          <span>Tenure</span>
                          <strong>{plan.tenure} months</strong>
                        </div>
                        <div>
                          <span>Minimum deposit</span>
                          <strong>{inr(plan.min)}</strong>
                        </div>
                      </div>
                      <button type="button" className="user-plan-card__button" onClick={() => setPick(plan)}>
                        <span>Enquire about this plan</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </article>
                  );
                })}
              </div>
              {!plans.length
                ? <Empty>No approved FD plans yet.</Empty>
                : !planSearch.filteredItems.length && (
                  <Empty>No matching FD plans. Change or erase the search text.</Empty>
                )}
            </section>
          </>
        ) : tab === 'mine' ? (
          <>
            <section className="user-subpage-heading">
              <div>
                <p className="user-eyebrow">KEEP TRACK</p>
                <h1>My enquiries</h1>
                <p>Review the plans you have asked our partner banks about.</p>
              </div>
              <span className="user-subpage-heading__count">
                <strong>{mine.length}</strong>
                {mine.length === 1 ? 'enquiry' : 'enquiries'}
              </span>
            </section>
            <EnquiryList
              list={mine}
              db={db}
              empty="You have not sent any enquiry yet. Pick a plan to start."
              canDelete
              refreshDb={refreshDb}
              toast={toast}
            />
          </>
        ) : (
          <Profile session={sess} />
        )}

        {pick && (
          <EnquiryForm
            plan={pick}
            bank={db.banks.find((bank) => bank.id === pick.bankId)}
            onSubmit={send}
            onClose={() => setPick(null)}
          />
        )}
      </Shell>
    </div>
  );
}
