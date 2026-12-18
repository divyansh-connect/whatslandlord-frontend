import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, Lock, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from './ui/Button';

declare global {
  interface Window {
    AuthorizeNetIFrame?: {
      onReceiveCommunication: (querystr: string) => void;
    };
  }
}

interface AcceptHostedModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  hostedUrl?: string;
  environment?: string;
  planName: string;
  amount: number;
  orderLabel?: string;
  hideCycleSuffix?: boolean;
  successSubtitle?: string;
  onSuccess: (txData: { transactionId: string; authCode?: string }) => void;
  onCancel: () => void;
  onFailure: (errorMsg: string, transactionId?: string) => void;
}

export const AcceptHostedModal: React.FC<AcceptHostedModalProps> = ({
  isOpen,
  onClose,
  token,
  hostedUrl = 'https://accept.authorize.net/payment/payment',
  environment,
  planName,
  amount,
  orderLabel = 'Plan Subscription',
  hideCycleSuffix = false,
  successSubtitle = 'Activating your Manager SaaS Workspace...',
  onSuccess,
  onCancel,
  onFailure,
}) => {
  const [paymentState, setPaymentState] = useState<'hosted' | 'processing' | 'success' | 'failed'>('hosted');
  const [errorMessage, setErrorMessage] = useState('');
  const [iframeHeight, setIframeHeight] = useState<number>(480);
  const formRef = useRef<HTMLFormElement>(null);
  const handledRef = useRef<boolean>(false);

  const callbacksRef = useRef({ onSuccess, onCancel, onFailure });
  callbacksRef.current = { onSuccess, onCancel, onFailure };

  const isYearly = planName.toLowerCase().includes('year') || planName.toLowerCase().includes('annual') || amount === 120;
  const isSandbox = (environment || '').toLowerCase() === 'sandbox' || hostedUrl.includes('test.authorize.net');

  useEffect(() => {
    if (isOpen) {
      handledRef.current = false;
      setErrorMessage('');
      setIframeHeight(620);
      if (!token) {
        setPaymentState('failed');
        setErrorMessage('Authorize.Net payment session token is missing. Please try again.');
      } else {
        setPaymentState('hosted');
      }
    }
  }, [isOpen, token]);

  useEffect(() => {
    if (isOpen && token && formRef.current && paymentState === 'hosted') {
      formRef.current.submit();
    }
  }, [isOpen, token, paymentState]);

  const handleCommunication = useCallback((rawData: string) => {
    if (typeof rawData !== 'string') return;
    const data = rawData.startsWith('#') ? rawData.substring(1) : rawData;

    try {
      if (data.includes('action=resizeWindow')) {
        const params = new URLSearchParams(data);
        const h = parseInt(params.get('height') || '', 10);
        if (!isNaN(h) && h > 200) {
          setIframeHeight(Math.max(h + 32, 560));
        }
        return;
      }

      if (data.includes('action=transactResponse')) {
        if (handledRef.current) return;
        handledRef.current = true;

        let transactionId = '';
        let authCode: string | undefined;
        let responseCode = '';
        let gatewayMessage = '';

        if (data.includes('response=')) {
          const urlParams = new URLSearchParams(data);
          const responseJsonStr = urlParams.get('response');
          if (responseJsonStr) {
            try {
              const responseObj = JSON.parse(responseJsonStr);
              transactionId = responseObj.transId ? String(responseObj.transId).trim() : '';
              responseCode = responseObj.responseCode !== undefined ? String(responseObj.responseCode) : '';
              authCode = responseObj.authorizationCode || responseObj.authorization || undefined;
              gatewayMessage =
                responseObj.errors?.[0]?.errorText ||
                responseObj.responseReasonDescription ||
                responseObj.message ||
                '';
            } catch (jsonErr) {
              console.error('Failed to parse Authorize.Net response JSON:', jsonErr);
            }
          }
        }

        const isApproved = responseCode === '1' && Boolean(transactionId) && transactionId !== '0';
        if (isApproved) {
          setPaymentState('success');
          setTimeout(() => {
            callbacksRef.current.onSuccess({ transactionId, authCode });
          }, 900);
        } else {
          const errMsg =
            gatewayMessage ||
            (transactionId === '0'
              ? 'Gateway is in Test Mode and did not generate a verifiable transaction ID (transId: 0).'
              : 'Transaction was declined or could not be verified.');
          setErrorMessage(errMsg);
          setPaymentState('failed');
          callbacksRef.current.onFailure(errMsg, transactionId && transactionId !== '0' ? transactionId : undefined);
        }
      } else if (data.includes('action=successfulSave')) {
        if (handledRef.current) return;
        handledRef.current = true;
        const msg = 'Payment confirmation did not include a valid transaction ID.';
        setErrorMessage(msg);
        setPaymentState('failed');
        callbacksRef.current.onFailure(msg);
      } else if (data.includes('action=cancel')) {
        if (handledRef.current) return;
        handledRef.current = true;
        callbacksRef.current.onCancel();
      }
    } catch {
      // Ignore unrelated browser messages
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    window.AuthorizeNetIFrame = {
      onReceiveCommunication: handleCommunication,
    };

    const handleMessage = (event: MessageEvent) => {
      if (typeof event.data === 'string') {
        handleCommunication(event.data);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (window.AuthorizeNetIFrame?.onReceiveCommunication === handleCommunication) {
        delete window.AuthorizeNetIFrame;
      }
    };
  }, [isOpen, handleCommunication]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100010] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl w-full max-w-3xl max-h-[92vh] my-auto shadow-2xl overflow-hidden flex flex-col transition-all duration-300">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex justify-between items-center border-b border-slate-800 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm tracking-wide">Authorize.Net Accept Hosted</h3>
                <span
                  className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md border ${
                    isSandbox
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  {isSandbox ? 'Sandbox' : 'Live'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">Official Hosted Payment Gateway</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                if (onCancel) onCancel();
              } catch {}
              try {
                if (onClose) onClose();
              } catch {}
            }}
            className="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Order Summary Bar */}
        <div className="bg-slate-100 dark:bg-slate-950/80 px-6 py-3 border-b border-slate-200 dark:border-white/5 flex justify-between items-center text-xs font-bold shrink-0">
          <div>
            <span className="text-slate-500 uppercase text-[10px] tracking-wider block">{orderLabel}</span>
            <span className="text-slate-900 dark:text-white text-sm font-extrabold">{planName}</span>
          </div>
          <div className="text-right">
            <span className="text-slate-500 uppercase text-[10px] tracking-wider block">Total Amount</span>
            <span className="text-emerald-600 dark:text-emerald-400 text-lg font-black">
              ${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: hideCycleSuffix ? 2 : 0, maximumFractionDigits: 2 })}
              {!hideCycleSuffix && (isYearly ? '/yr' : '/mo')}
            </span>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-2 sm:p-4 overflow-y-auto flex-1">
          {paymentState === 'processing' && (
            <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
              <Loader2 className="w-12 h-12 text-blue-500 animate-spin" />
              <div>
                <h4 className="font-black text-base text-slate-900 dark:text-white">Verifying Payment...</h4>
                <p className="text-xs text-slate-500 mt-1">Connecting to Authorize.Net Secure Gateway</p>
              </div>
            </div>
          )}

          {paymentState === 'success' && (
            <div className="py-10 flex flex-col items-center justify-center space-y-4 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500 animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="font-black text-lg text-slate-900 dark:text-white">Payment Approved!</h4>
                <p className="text-xs text-slate-500 mt-1">{successSubtitle}</p>
              </div>
            </div>
          )}

          {paymentState === 'failed' && (
            <div className="py-8 flex flex-col items-center justify-center space-y-4 text-center">
              <div className="w-14 h-14 rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-500">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="font-black text-base text-slate-900 dark:text-white">Payment Failed</h4>
                <p className="text-xs text-rose-500 font-medium max-w-xs leading-relaxed">{errorMessage}</p>
              </div>
              <div className="flex items-center gap-3 mt-2">
                {token && (
                  <Button
                    onClick={() => {
                      handledRef.current = false;
                      setPaymentState('hosted');
                    }}
                    className="text-xs bg-slate-800 text-white font-bold h-9"
                  >
                    Try Again
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onCancel();
                  }}
                  className="text-xs font-bold h-9"
                >
                  Back to Form
                </Button>
              </div>
            </div>
          )}

          {paymentState === 'hosted' && token && (
            <div className="space-y-4">
              <form
                ref={formRef}
                action={hostedUrl}
                method="POST"
                target="add_payment_iframe"
                className="hidden"
              >
                <input type="hidden" name="token" value={token} />
              </form>
              <iframe
                name="add_payment_iframe"
                title="AuthorizeNetHostedForm"
                style={{ height: `${iframeHeight}px`, minWidth: '100%' }}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white transition-all block"
                frameBorder="0"
              />
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="bg-slate-50 dark:bg-slate-950/50 p-3 border-t border-slate-200 dark:border-white/5 text-center text-[10px] text-slate-400 font-semibold flex items-center justify-center space-x-2 shrink-0">
          <Lock className="w-3 h-3 text-emerald-500" />
          <span>256-Bit SSL Encrypted • Authorize.Net Hosted Gateway</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
