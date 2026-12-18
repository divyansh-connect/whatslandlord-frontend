import React, {useRef, useState} from 'react';
import {View, Text, Pressable} from 'react-native';
import {useAuthStore} from '../store/useStore';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const base = process.env.EXPO_PUBLIC_API_URL;
const enabled = process.env.EXPO_PUBLIC_NUMBER_PILOT === 'true' &&
  /^https:\/\/(?:[a-z0-9-]+\.)*(?:[a-z0-9-]+-)?staging(?:-[a-z0-9-]+)?\.[a-z0-9.-]+\/api\/v1$/i.test(base || '');

// Capabilities belong to the number. Access and messaging states are separate checks.
function serviceLines(offer) {
  const {provider, voice, sms, mms, fax, employeeAssigned, voiceGrant, smsGrant, mmsGrant, smsStatus, mmsStatus} = offer;
  const flags = [mms, fax, employeeAssigned, voiceGrant, smsGrant, mmsGrant];
  const statuses = ['READY', 'PENDING', 'UNCONFIGURED', 'BLOCKED', 'SUSPENDED'];
  if ((provider !== undefined && !['TWILIO', 'TELNYX', 'OTHER'].includes(provider)) ||
      flags.some(flag => flag !== undefined && typeof flag !== 'boolean') ||
      [smsStatus, mmsStatus].some(s => s != null && !statuses.includes(s))) throw Error('Invalid service details');
  if ([provider, ...flags, smsStatus, mmsStatus].every(value => value === undefined)) return null;

  const capabilities = [voice && 'Voice', sms && 'SMS', mms && 'MMS', fax && 'Fax'].filter(Boolean);
  const lines = provider ? ['Provider · ' + provider] : [];
  lines.push('Number capabilities · ' + (capabilities.join(' / ') || 'None reported'));
  if (fax === true && !voice) {
    lines.push('Dedicated fax number. Confirm routing and mailbox access with your administrator.');
  }
  if (offer.state !== 'OWNED') return lines;

  const grant = (value) => value === true ? 'Granted' : value === false ? 'Not granted' : 'Unknown';
  lines.push('Employee extension · ' + (employeeAssigned === true ? 'Assigned' :
    employeeAssigned === false ? 'Unassigned' : 'Unknown'));
  lines.push('Voice access · ' + grant(voiceGrant));
  lines.push('SMS access · ' + grant(smsGrant) + ' · Status ' + (smsStatus ?? 'unknown'));
  lines.push('MMS access · ' + grant(mmsGrant) + ' · Status ' + (mmsStatus ?? 'unknown'));
  lines.push('Fax capability · ' + (fax === true ? 'Yes' : fax === false ? 'No' : 'Unknown'));
  if (fax && !voice) {
    lines.push('Check that a test page arrives in the assigned mailbox.');
  } else {
    lines.push('Test calls, message delivery and fax separately. Incoming calls require separate routing.');
  }
  return lines;
}

function authorized(user, companyId) {
  return enabled && uuid.test(companyId) && user?.id && user.token &&
    user.isPrimary === true && user.role === 'Property Manager' && user.companyId === companyId;
}

function Button({title, onPress, disabled = false}) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={{padding: 12, borderRadius: 8, backgroundColor: disabled ? '#64748b' : '#1d4ed8'}}>
    <Text style={{textAlign: 'center', color: '#fff', fontWeight: '600'}}>{title}</Text>
  </Pressable>;
}

export function CompanyNumberPurchase({companyId}) {
  const user = useAuthStore(s => s.user);
  if (!authorized(user, companyId)) return null;
  return <Order key={user.id + ':' + companyId} user={user} companyId={companyId}/>;
}

function Order({user, companyId}) {
  const [offer, setOffer] = useState(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const current = () => useAuthStore.getState().user === user && authorized(user, companyId);

  async function request(buy = false) {
    if (lock.current || !current()) return;
    if (buy && (!review || offer?.state !== 'AVAILABLE')) return;
    lock.current = true;
    setBusy(true);
    setReview(false);
    setMessage('');
    setOffer(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      // The shared mobile POST helper retries connection resets. Orders must be single attempt.
      const response = await fetch(base + '/company-communications/' + companyId + '/number', {
        signal: controller.signal, method: buy ? 'POST' : 'GET', redirect: 'error',
        headers: {Authorization: 'Bearer ' + user.token, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'},
        ...(buy ? {body: JSON.stringify({offerId: offer.offerId, phoneNumber: offer.phoneNumber, confirmed: true})} : {})
      });
      if (!response.ok) throw Error('Unavailable');
      const {data} = await response.json();
      if (!uuid.test(data.offerId) || !/^\+1[2-9]\d{9}$/.test(data.phoneNumber) ||
          !['AVAILABLE', 'OWNED', 'REVIEW'].includes(data.state) ||
          typeof data.voice !== 'boolean' || typeof data.sms !== 'boolean' ||
          (buy && offer?.fax === true && data.state === 'OWNED' &&
            (data.provider !== offer.provider || data.fax !== true || data.voice !== false)) ||
          (data.state === 'AVAILABLE' && (data.fax === true
            ? data.provider !== 'TELNYX' || data.voice
            : !data.voice || !data.sms)) ||
          (buy && (data.state === 'AVAILABLE' || data.offerId !== offer.offerId ||
            data.phoneNumber !== offer.phoneNumber))) throw Error('Invalid offer');
      const lines = serviceLines(data);
      if (current()) setOffer({...data, lines});
    } catch {
      if (current()) setMessage(buy ? 'Purchase status unknown. Check status before ordering again.' :
        'No approved number available. Check your session or contact your administrator.');
    } finally {
      clearTimeout(timer);
      lock.current = false;
      setBusy(false);
    }
  }

  return <View style={{gap: 10, padding: 12, backgroundColor: '#f1f5f9', borderRadius: 12}}>
    <Text style={{fontSize: 17, fontWeight: '600'}}>Company phone number</Text>
    <Button disabled={busy} title={busy ? 'Checking...' : offer || message ? 'Check number status' :
      'Find an approved number'} onPress={() => request()}/>
    {!!message && <Text accessibilityLiveRegion="polite">{message}</Text>}
    {offer && <>
      <Text style={{fontWeight: '600'}}>{offer.phoneNumber}</Text>
      {offer.lines ? <View style={{gap: 6}} accessibilityLiveRegion="polite">
        {offer.state === 'OWNED' && <Text style={{fontWeight: '600'}}>Number owned.</Text>}
        {offer.lines.map(line => <Text key={line}>{line}</Text>)}
      </View> : <>
        <Text>{[offer.voice && 'Voice', offer.sms && 'SMS'].filter(Boolean).join(' / ')} · Fax checked separately</Text>
        {offer.state === 'OWNED' && <Text>Number owned. Verify outbound calls and SMS on the employee’s extension. Incoming calls require separate routing.</Text>}
      </>}
      {offer.state === 'REVIEW' && <Text>Review pending. Do not place another order.</Text>}
      {offer.state === 'AVAILABLE' && (!review ?
        <Button title="Buy number" onPress={() => setReview(true)}/> :
        <>
          <Text>Buy {offer.phoneNumber} for this company? Carrier charges may include recurring fees. Confirm only if the rate is approved.</Text>
          <Button title="Cancel" onPress={() => setReview(false)}/>
          <Button title="Confirm purchase" onPress={() => request(true)}/>
        </>)}
    </>}
  </View>;
}
