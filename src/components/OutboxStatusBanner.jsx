import React from 'react';

/**
 * Shared pending/syncing/error/success outbox banner rendered in both Child and Caregiver views.
 * Never counts queued outbox items as confirmed history or stars until Firestore confirms persistence.
 */
export function OutboxStatusBanner({
  isCloudUser = false,
  pendingOutbox = [],
  isSyncingOutbox = false,
  outboxNotice = '',
  outboxSuccessNotice = '',
  onRetrySync,
  onDismissSuccess,
  className = 'max-w-6xl mx-auto px-4 sm:px-6 pt-4'
}) {
  if (!isCloudUser) {
    return null;
  }

  return (
    <>
      {(pendingOutbox.length > 0 || outboxNotice) && (
        <div
          data-testid="pending-outbox-banner"
          role="status"
          aria-live="polite"
          className={className}
        >
          <div className="rounded-2xl bg-luma-butter-soft border border-luma-butter px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-luma-navy">
            <div className="space-y-0.5">
              {pendingOutbox.length > 0 && (
                <p>
                  {(() => {
                    const unsyncedCount = pendingOutbox.filter((e) => !e.sessionSynced).length;
                    const levelPendingCount = pendingOutbox.filter(
                      (e) => e.sessionSynced && !e.levelSynced
                    ).length;
                    const permanentCount = pendingOutbox.filter(
                      (e) => e.status === 'failed_permanent'
                    ).length;

                    if (isSyncingOutbox) {
                      return `Syncing ${pendingOutbox.length} queued ${
                        pendingOutbox.length === 1 ? 'item' : 'items'
                      } to your account...`;
                    }
                    if (permanentCount > 0 && permanentCount === pendingOutbox.length) {
                      return `${permanentCount} queued ${
                        permanentCount === 1 ? 'item' : 'items'
                      } could not sync automatically and paused to protect your queue.`;
                    }
                    if (unsyncedCount > 0) {
                      return `${unsyncedCount} pending ${
                        unsyncedCount === 1 ? 'session' : 'sessions'
                      } queued (${pendingOutbox.length} total) waiting to sync. Stars and progress count after syncing succeeds.`;
                    }
                    return `${levelPendingCount} difficulty level ${
                      levelPendingCount === 1 ? 'update' : 'updates'
                    } waiting to sync.`;
                  })()}
                </p>
              )}
              {outboxNotice && (
                <p className="text-luma-coral font-medium">{outboxNotice}</p>
              )}
            </div>
            {pendingOutbox.length > 0 && onRetrySync && (
              <button
                type="button"
                onClick={onRetrySync}
                disabled={isSyncingOutbox}
                className="px-3.5 py-1.5 rounded-xl bg-white border border-luma-border text-luma-navy font-bold hover:bg-luma-cream transition-colors disabled:opacity-60"
              >
                {isSyncingOutbox ? 'Syncing...' : 'Retry Sync'}
              </button>
            )}
          </div>
        </div>
      )}

      {pendingOutbox.length === 0 && !outboxNotice && outboxSuccessNotice && (
        <div
          data-testid="outbox-success-banner"
          role="status"
          aria-live="polite"
          className={className}
        >
          <div className="rounded-2xl bg-luma-sage-soft border border-luma-sage px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-luma-forest">
            <span>{outboxSuccessNotice}</span>
            {onDismissSuccess && (
              <button
                type="button"
                onClick={onDismissSuccess}
                className="px-2.5 py-1 rounded-lg bg-white/80 border border-luma-border text-luma-navy font-bold hover:bg-white transition-colors"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
