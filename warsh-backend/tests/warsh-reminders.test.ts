import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

test("Android reminder reconciliation, consent and study-day boundaries", async () => {
  const alarms = new Map<string, any>([["warsh-streak-risk-2026-11-01", {}], ["unrelated", {}]]);
  const h = {
    prefs: {} as Record<string, boolean>,
    progress: { dailyGoalMet: false, streak: 4 },
    offline: false,
    alarms,
    now: Date.parse("2026-12-17T12:00:00Z"),
  };
  const mocks: Record<string, string> = {
    "expo-constants": "export default {}",
    "expo-device": "export const isDevice=true",
    "react-native": "export const Platform={OS:'android'}",
    "../constants/theme": "export const WarshPalette={}",
    "../i18n": "export const translate=(_,k)=>k",
    "../stores/authStore": "export const useAuthStore={getState:()=>({})}",
    "./analytics": "export function track(){}",
    "./api": "export default {get:async()=>{if(h.offline) throw Error();return {data:{data:h.progress}}}}",
    "@react-native-async-storage/async-storage": "export default {getItem:async()=>JSON.stringify(h.prefs)}",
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
  } finally {
    if(tz===undefined) delete process.env.TZ;
    else process.env.TZ=tz;
  }
});
