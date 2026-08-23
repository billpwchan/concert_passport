'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { SavedEventRecord } from '@/db/events';
import { formatVenueTime } from '@/lib/domain/lifecycle';
import { eventLinkActionKey, primaryEventHref } from '@/lib/domain/event-link';
import { usePreferences } from './preferences-provider';

export function SavedShowsDirectory({ events }: { events: SavedEventRecord[] }) {
  const { dateLocale, t } = usePreferences();
  const next = events[0];
  const remaining = events.slice(1);
  const nextTarget = next ? primaryEventHref(next) : undefined;
  return (
    <section className="saved-shows-section">
      {events.length ? (
        <>
          <article className="next-plan-feature">
            <Image
              className="next-plan-image"
              src={next.imageUrl ? `/api/v1/events/${encodeURIComponent(next.id)}/image` : '/visuals/arena-awaiting-v1.jpg'}
              alt=""
              fill
              unoptimized={Boolean(next.imageUrl)}
              sizes="(max-width: 760px) 100vw, 1400px"
            />
            <span className="next-plan-scrim" aria-hidden="true" />
            <div className="next-plan-content">
              <span>{t('plans.nextSaved')}</span>
              <strong className="next-plan-countdown">{formatVenueTime(next.startsAt, next.timezone ?? 'UTC', dateLocale)}</strong>
              <h2>{next.artist ?? next.name}</h2>
              <p>{next.name}</p>
              <dl>
                <div><dt>{next.countryCode ?? 'APAC'}</dt><dd>{next.city ?? next.venue ?? '—'}</dd></div>
                <div><dt>{t('event.venue')}</dt><dd>{next.venue ?? t('plans.venuePending')}</dd></div>
              </dl>
              {nextTarget?.external ? (
                <a className="button-primary" href={nextTarget.href} target="_blank" rel="noreferrer">
                  {t(eventLinkActionKey(next.bestLinkRole))} ↗
                </a>
              ) : (
                <Link className="button-primary" href={nextTarget?.href ?? '/atlas'}>{t('plans.openListing')} →</Link>
              )}
            </div>
            {next.imageUrl && next.imageSourceUrl ? (
              <a className="media-credit" href={next.imageSourceUrl} target="_blank" rel="noreferrer">
                {next.imageAttribution ?? 'Image · Ticketmaster'} ↗
              </a>
            ) : null}
          </article>
          {remaining.length ? (
            <div className="saved-shows-more">
              <div className="section-heading">
                <div><span>{t('plans.savedEyebrow')}</span><h2>{t('plans.moreSaved')}</h2></div>
                <strong>{remaining.length}</strong>
              </div>
              <div className="saved-show-list">
                {remaining.map((event) => {
                  const target = primaryEventHref(event);
                  const content = (
                    <>
                      <span className="saved-show-date">{formatVenueTime(event.startsAt, event.timezone ?? 'UTC', dateLocale)}</span>
                      <span><strong>{event.artist ?? event.name}</strong><small>{event.name}</small></span>
                      <span><strong>{event.city ?? event.countryCode ?? '—'}</strong><small>{event.venue ?? t('plans.venuePending')}</small></span>
                      <span className="official-link-label">
                        {t(eventLinkActionKey(event.bestLinkRole))} {target.external ? '↗' : '→'}
                      </span>
                    </>
                  );
                  return target.external ? (
                    <a href={target.href} target="_blank" rel="noreferrer" key={event.id}>{content}</a>
                  ) : (
                    <Link href={target.href} key={event.id}>{content}</Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="product-empty-state">
          <h3>{t('plans.emptyTitle')}</h3>
          <p>{t('plans.emptyDescription')}</p>
          <a className="button-primary" href="/atlas">{t('plans.findShows')}</a>
        </div>
      )}
    </section>
  );
}
