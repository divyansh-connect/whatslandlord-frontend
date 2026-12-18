import {CompanyNumberPurchase} from './CompanyNumberPurchase';
import React, {useState,useRef} from 'react';
import {View,Text,Pressable} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import {useAuthStore} from '../store/useStore';
import {CompanyCommunicationsFields} from './CompanyCommunicationsFields';

const empty={phoneNumberId:null,profileId:null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const unwrap=r=>r?.data??r;
export function CompanyCommunicationsSetup({companyId,onDone}){
 const {user,logout,refreshAccessToken}=useAuthStore();
 const actorId=user?.id,key='wl.communications.intent.'+actorId+'.'+companyId,path='/company-communications/'+encodeURIComponent(companyId);
 const [options,setOptions]=useState(null),[value,setValue]=useState(empty),[revision,setRevision]=useState(null),[pending,setPending]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 const authorized=()=>Boolean(actorId&&useAuthStore.getState().user?.id===actorId&&uuid.test(companyId));
 const run=async fn=>{if(lock.current||!authorized())return;lock.current=true;setBusy(true);setMessage('');try{await fn()}catch{setMessage('Setup is not available or the request needs review. Registration is unchanged. Retry the same saved request if present.')}finally{lock.current=false;setBusy(false)}};
 const get=async suffix=>unwrap(await apiClient.get(path+suffix,logout,refreshAccessToken));
 const load=()=>run(async()=>{
   setOptions(null);setRevision(null);
   const stored=await AsyncStorage.getItem(key);
   if(stored){const intent=JSON.parse(stored);setPending(intent);setValue({phoneNumberId:intent.phoneNumberId,profileId:intent.profileId})}
   const [choices,current]=await Promise.all([get('/options'),get('')]);
   if(!authorized())return;
   setOptions(choices);setRevision(current.revision);
   if(!stored){setPending(null);setValue(current.selection?{phoneNumberId:current.selection.phoneNumberId,profileId:current.selection.profileId}:empty)}
 });
 const save=()=>run(async()=>{
   let intent=pending;const existing=await AsyncStorage.getItem(key);if(existing)intent=JSON.parse(existing);
   if(!intent){if(!options||revision===null)return;const issued=await get('/request-id');if(!authorized()||!uuid.test(issued.requestId))throw Error('Invalid request identity');intent={requestId:issued.requestId,expectedRevision:revision,phoneNumberId:value.phoneNumberId,profileId:value.profileId};await AsyncStorage.setItem(key,JSON.stringify(intent));setPending(intent)}
   if(!authorized())return;
   const result=unwrap(await apiClient.post(path,intent,logout,refreshAccessToken));
   if(result.requestId!==intent.requestId||result.providerRouteChanged!==false)throw Error('Unexpected result');
   if(result.needsReconciliation){setMessage('Request saved; reconciliation is pending. Retry this same request later.');return}
   await AsyncStorage.removeItem(key);setPending(null);setOptions(null);setRevision(null);
   setMessage(result.phase==='PENDING_ASSIGNMENT'?'Assignment pending review. Routing has not been activated.':result.phase==='ASSIGNMENT_WITHDRAWN'?'Assignment was withdrawn. Routing was not changed.':'Selection saved. Routing has not been activated.');
 });
 const button=(label,action,disabled)=> <Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={{padding:12,borderWidth:1,borderColor:'#cbd5e1',borderRadius:8,opacity:disabled?.5:1}}><Text style={{color:'#2563eb'}}>{label}</Text></Pressable>;
 return <View style={{gap:10,padding:10,backgroundColor:'#fff'}}><CompanyNumberPurchase companyId={companyId}/><CompanyCommunicationsFields options={options} value={value} onChange={setValue} disabled={busy||!!pending} loading={busy&&!options}/>{!!message&&<Text accessibilityLiveRegion="polite">{message}</Text>}{button('Load / refresh authorized choices',load,busy)}{button(pending?'Retry saved request':'Save selection',save,busy||(!pending&&(!options||revision===null)))}{onDone&&button('Done / skip for now',onDone,busy)}</View>
}
