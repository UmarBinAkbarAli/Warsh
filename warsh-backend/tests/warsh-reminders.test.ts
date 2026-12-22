import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

test("Android reminder reconciliation, consent and study-day boundaries", async () => {
  const alarms = new Map<string, any>([["warsh-streak-risk-2026-11-01", {}], ["unrelated", {}]]);
  const h = {
    prefs: {} as Record<string, boolean>,
    progress: { userName: "Amina", dailyGoalMet: false, streak: 4 },
    offline: false,
    slow: null as Promise<void> | null,
    user: { id: "u1", name: "Amina" },
    store: {} as Record<string, string>,
    alarms,
    now: Date.parse("2026-12-17T12:00:00Z"),
  };
  const mocks: Record<string, string> = {
    "expo-constants": "export default {}",
    "expo-device": "export const isDevice=true",
    "react-native": "export const Platform={OS:'android'}",
    "../constants/theme": "export const WarshPalette={}",
    "../i18n": "export const translate=(_,k,p)=>p?.name?k+':'+p.name:k",
    "../stores/authStore": "export const useAuthStore={getState:()=>({user:h.user})}",
    "./analytics": "export function track(){}",
    "./api": "export default {get:async()=>{const data={...h.progress};if(h.slow) await h.slow;if(h.offline) throw Error();return {data:{data}}}}",
    "@react-native-async-storage/async-storage": "export default {getItem:async(k)=>k==='warsh_settings'?JSON.stringify(h.prefs):h.store[k]??null,setItem:async(k,v)=>{h.store[k]=v}}",
    "expo-notifications": `
      export const AndroidImportance={}, SchedulableTriggerInputTypes={DATE:'date',DAILY:'daily'};
      export function setNotificationHandler(){}
      export async function setNotificationChannelAsync(){}
      export async function getPermissionsAsync(){return {status:'granted'}}
      export async function getAllScheduledNotificationsAsync(){return [...h.alarms.keys()].map(identifier=>({identifier}))}
      export async function cancelScheduledNotificationAsync(id){h.alarms.delete(id)}
      export async function scheduleNotificationAsync(a){h.alarms.set(a.identifier || 'milestone',a)}
      export async function cancelAllScheduledNotificationsAsync(){h.alarms.clear()}
    `,
  };
  const result = await build({
    entryPoints: ["../warsh-app/services/notifications.ts"], bundle: true, write: false,
    platform: "node", format: "cjs",
    plugins: [{name:"mock",setup(b){
      b.onResolve({filter:/.*/}, a => mocks[a.path] ? {path:a.path,namespace:"mock"} : undefined);
      b.onLoad({filter:/.*/,namespace:"mock"}, a => ({contents:mocks[a.path]}));
    }}],
  });
  const m = {exports:{} as any};
  const tz = process.env.TZ;
  process.env.TZ = "Asia/Karachi";
  try {
    new Function("module","h","Date",result.outputFiles[0].text)(m,h,
      class extends Date { constructor(...args:any[]) { super(...(args.length ? args : [h.now]) as [number]); } });
    const service = m.exports;
    const refresh = () => service.enableReminders({ask:false});
    const today = "warsh-daily-reminder-2026-12-17";
    await refresh();
    assert.equal(alarms.has("warsh-streak-risk-2026-11-01"),false);
    assert.equal(alarms.get(today).content.title,"notifications.streakTitle");
    assert.equal(alarms.size,9);

    // Opening the app offline keeps tonight's streak warning and the name.
    h.offline=true;
    await refresh();
    assert.equal(alarms.get(today).content.title,"notifications.streakTitle");
    assert.equal(alarms.get("warsh-daily-reminder-2026-12-18").content.title,"notifications.dailyTitle:Amina");
    // The next study day, the streak is no longer known to be alive.
    h.now+=86400000;
    await refresh();
    assert.equal(alarms.get("warsh-daily-reminder-2026-12-18").content.title,"notifications.dailyTitle:Amina");
    h.now-=86400000;
    // A lesson just finished: tonight stays quiet, and still does on reopening.
    await service.enableReminders({ask:false,goalMet:true});
    assert.equal(alarms.has(today),false);
    await refresh();
    assert.equal(alarms.has(today),false);
    // A different learner on this device never inherits that state.
    h.user={id:"u2",name:"Bilal"};
    await refresh();
    assert.equal(alarms.get(today).content.title,"notifications.dailyTitle:Bilal");
    h.user={id:"u1",name:"Amina"};
    h.offline=false;

    h.progress.dailyGoalMet=true;
    await refresh();
    assert.equal(alarms.has(today),false);
    assert.ok(alarms.has("warsh-daily-reminder-2026-12-18"));
    h.prefs={dailyReminderEnabled:false,streakRiskEnabled:false,milestoneEnabled:false};
    h.offline=true;
    await refresh();
    await service.fireMilestoneNotification("award");
    assert.deepEqual([...alarms.keys()],["unrelated"]);
    h.offline=false;
    h.prefs={dailyReminderEnabled:true,wordOfDayEnabled:false};
    process.env.TZ="America/New_York";
    await refresh();
    assert.ok(alarms.has(today)); // 8 PM New York is already the next Warsh day
    assert.equal(alarms.has("warsh-word-of-day"),false);
    await Promise.all([refresh(),service.cancelAllNotifications()]);
    assert.equal(alarms.size,0);

    // Logout does not wait for a progress request that is still in flight, and
    // that request cannot bring the reminders back when it finally answers.
    let answer=()=>{};
    h.slow=new Promise<void>(resolve=>{answer=resolve});
    const inFlight=refresh();
    const outcome=await Promise.race([
      service.cancelAllNotifications().then(()=>"cancelled"),
      new Promise(resolve=>setTimeout(()=>resolve("blocked"),500)),
    ]);
    assert.equal(outcome,"cancelled");
    answer();
    await inFlight;
    assert.equal(alarms.size,0);

    // An older, slower answer does not overwrite a newer refresh.
    process.env.TZ="Asia/Karachi";
    h.progress.dailyGoalMet=false;
    h.slow=new Promise<void>(resolve=>{answer=resolve});
    const stale=refresh();
    await new Promise(resolve=>setTimeout(resolve,20));
    h.slow=null;
    h.progress.dailyGoalMet=true;
    await refresh();
    answer();
    await stale;
    assert.equal(alarms.has(today),false);
  } finally {
    if(tz===undefined) delete process.env.TZ;
    else process.env.TZ=tz;
  }
});
