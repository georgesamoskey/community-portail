/** Réglages d'alertes, comme les regroupe `NotificationSettingsScreen` (Android). */

const GROUPS = {
  chat: ["new_message"],
  cotisations: [
    "new_cotisation",
    "cotisation_declared",
    "cotisation_confirmed",
    "cotisation_rejected",
  ],
  tontines: [
    "tontine_invited",
    "tontine_started",
    "tontine_round_open",
    "tontine_round_paid",
    "tontine_round_defaulted",
    "tontine_beneficiary",
    "tontine_completed",
    "tontine_cancelled",
  ],
  deadlines: ["deadline_reminder"],
} as const;

export type AlertGroup = keyof typeof GROUPS;

type TypePreference = Record<string, unknown> & { push?: boolean };

export type RawAlertSettings = {
  channelPreferences?: {
    push?: boolean;
    inApp?: boolean;
    email?: boolean;
    sms?: boolean;
  };
  typePreferences?: Record<string, TypePreference | undefined> | null;
  quietHours?: { enabled?: boolean; start?: string; end?: string };
  digestPreferences?: {
    daily?: boolean;
    weekly?: boolean;
    digestTime?: string;
  };
  doNotDisturb?: boolean;
};

export type Alerts = Record<AlertGroup, boolean> & {
  push: boolean;
  inApp: boolean;
  email: boolean;
  sms: boolean;
  quiet: boolean;
  quietStart: string;
  quietEnd: string;
  dnd: boolean;
  weekly: boolean;
  daily: boolean;
};

/** Un groupe n'est actif que si tous ses types le sont. */
export function readAlerts(raw: RawAlertSettings): Alerts {
  const channels = raw.channelPreferences ?? {};
  const on = (group: AlertGroup) =>
    GROUPS[group].every((type) => raw.typePreferences?.[type]?.push !== false);
  return {
    push: channels.push !== false,
    inApp: channels.inApp !== false,
    email: channels.email === true,
    sms: channels.sms === true,
    chat: on("chat"),
    cotisations: on("cotisations"),
    tontines: on("tontines"),
    deadlines: on("deadlines"),
    quiet: raw.quietHours?.enabled === true,
    quietStart: raw.quietHours?.start || "22:00",
    quietEnd: raw.quietHours?.end || "08:00",
    dnd: raw.doNotDisturb === true,
    weekly: raw.digestPreferences?.weekly !== false,
    daily: raw.digestPreferences?.daily === true,
  };
}

/**
 * Corps du `PUT /notifications/settings` pour un seul changement. Le serveur
 * fusionne champ par champ : n'envoyer que ce qui change évite d'écraser un
 * groupe partiellement réglé ailleurs.
 */
export function alertPatch(
  raw: RawAlertSettings,
  key: keyof Alerts,
  value: boolean,
): RawAlertSettings {
  switch (key) {
    case "push":
    case "inApp":
    case "email":
    case "sms":
      return { channelPreferences: { [key]: value } };
    case "chat":
    case "cotisations":
    case "tontines":
    case "deadlines":
      return {
        typePreferences: Object.fromEntries(
          GROUPS[key].map((type) => [
            type,
            { ...raw.typePreferences?.[type], push: value },
          ]),
        ),
      };
    case "quiet": {
      const now = readAlerts(raw);
      return {
        quietHours: {
          enabled: value,
          start: now.quietStart,
          end: now.quietEnd,
        },
      };
    }
    case "dnd":
      return { doNotDisturb: value };
    case "weekly":
    case "daily":
      return { digestPreferences: { [key]: value } };
    default:
      return {};
  }
}
