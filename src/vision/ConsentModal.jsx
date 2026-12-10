import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { ShieldCheck, Lock, AlertCircle, X, Check, VideoOff } from 'lucide-react';

export function ConsentModal({
  isOpen,
  onClose,
  isEnabled,
  errorMessage = '',
  onToggleConsent
}) {
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const dialogRef = useRef(null);

  useModalFocusTrap({
    isOpen,
    dialogRef,
    onEscape: onClose
  });

  useEffect(() => {
    if (!isOpen) return;
    setAgreed(false);
    setLocalError('');
  }, [isOpen]);

  if (!isOpen) return null;

  const activeError = localError || errorMessage;

  const handleConfirm = async () => {
    setSubmitting(true);
    setLocalError('');
    try {
      const res = await onToggleConsent(true);
      if (res?.ok !== false) {
        onClose();
      } else if (res?.message) {
        setLocalError(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async () => {
    await onToggleConsent(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-luma-ink/40 backdrop-blur-sm">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 border border-luma-border shadow-luma-editorial overflow-hidden flex flex-col max-h-[90vh] focus:outline-none"
        role="dialog"
        aria-labelledby="consent-modal-title"
        aria-modal="true"
      >
        <div className="flex items-center justify-between pb-4 border-b border-luma-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-luma-forest text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="consent-modal-title" className="font-display text-lg font-semibold text-luma-ink">
                Optional Camera Privacy &amp; Consent
              </h2>
              <p className="text-xs text-luma-ink-soft">Off by default · Local browser check only</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-luma-ink-soft hover:text-luma-ink rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-4 overflow-y-auto text-xs sm:text-sm text-luma-ink-muted leading-relaxed">
          <div className="p-4 bg-luma-ivory rounded-xl border border-luma-border space-y-2">
            <div className="flex items-center gap-2 font-semibold text-luma-forest">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>What happens if you turn the camera on:</span>
            </div>
            <ul className="list-disc pl-5 space-y-1.5 text-luma-ink text-xs">
              <li>
                <strong>In-Browser Only:</strong> Checks locally whether a live camera feed is active while you practice.
              </li>
              <li>
                <strong>No Recording or Uploads:</strong> Luma never records, saves, captures photos, or sends video to any server.
              </li>
              <li>
                <strong>No Face ID or Biometrics:</strong> No face images or biometric templates are created or stored.
              </li>
              <li>
                <strong>Always Optional:</strong> You can turn it off immediately with the Stop Camera button or when signing out.
              </li>
            </ul>
          </div>

          <div className="p-3.5 bg-luma-blue-soft rounded-xl border border-luma-blue flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-luma-forest flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-luma-ink">
              <strong>Plain-Language Notice:</strong> Camera presence is optional and never diagnoses ADHD, evaluates mental states, or measures attention medically.
            </p>
          </div>

          {activeError && (
            <div
              role="alert"
              className="p-3.5 bg-luma-peach-soft rounded-xl border border-luma-peach text-xs font-semibold text-luma-navy"
            >
              {activeError}
            </div>
          )}

          {!isEnabled ? (
            <div className="pt-1">
              <label
                htmlFor="consent-agree-checkbox"
                className="flex items-start gap-3 p-3.5 rounded-xl border border-luma-border hover:bg-luma-ivory cursor-pointer"
              >
                <input
                  id="consent-agree-checkbox"
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-luma-forest rounded cursor-pointer"
                />
                <span className="text-xs text-luma-ink">
                  I am the parent or caregiver. I understand the camera stays strictly local without recording or storing images, and I choose to enable it for this session.
                </span>
              </label>
            </div>
          ) : (
            <div
              role="status"
              className="p-3 bg-luma-sage-soft rounded-xl text-center text-xs text-luma-forest font-semibold"
            >
              Camera feed is currently <strong>Active</strong> in this browser tab.
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-luma-border flex items-center justify-end gap-3">
          {isEnabled ? (
            <Button
              type="button"
              onClick={handleDisable}
              variant="danger"
              size="md"
              icon={VideoOff}
            >
              Stop Camera
            </Button>
          ) : (
            <>
              <Button type="button" onClick={onClose} variant="ghost" size="md">
                Not Now
              </Button>
              <Button
                type="button"
                onClick={handleConfirm}
                variant="primary"
                size="md"
                disabled={!agreed || submitting}
                icon={Check}
              >
                {submitting ? 'Starting...' : 'Grant Consent & Enable'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
