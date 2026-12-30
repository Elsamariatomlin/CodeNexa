"use client";

import React, { useId, useMemo, useState } from "react";
import { Bell, Moon, Palette, Save, Sliders, Sun } from "lucide-react";
import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  LANGUAGE_DESCRIPTORS,
} from "@/lib/analysis/types";
import { EditorFontSize, NotificationPreferences } from "@/types";
import { useTheme } from "@/context/ThemeContext";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";

interface WorkspacePreferences {
  workspaceName: string;
  defaultLanguage: AnalysisLanguage;
  strictnessLevel: "standard" | "strict" | "relaxed";
  autoFormatSuggestions: boolean;
}

const INITIAL_WORKSPACE_PREFS: WorkspacePreferences = {
  workspaceName: "CodeNexa Workspace",
  defaultLanguage: "javascript",
  strictnessLevel: "standard",
  autoFormatSuggestions: true,
};

const INITIAL_NOTIFICATION_PREFS: NotificationPreferences = {
  reviewCompleted: true,
  criticalIssues: true,
  weeklyDigest: false,
  productUpdates: false,
  emailChannel: true,
  inAppChannel: true,
};

export default function SettingsPage() {
  const { theme, setTheme, editorFontSize, setEditorFontSize } = useTheme();
  const [account, setAccount] = useState<WorkspacePreferences>(
    INITIAL_WORKSPACE_PREFS
  );
  const [savedAccount, setSavedAccount] = useState<WorkspacePreferences>(
    INITIAL_WORKSPACE_PREFS
  );
  const [notifications, setNotifications] = useState<NotificationPreferences>(
    INITIAL_NOTIFICATION_PREFS
  );
  const [savedNotifications, setSavedNotifications] =
    useState<NotificationPreferences>(INITIAL_NOTIFICATION_PREFS);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const statusId = useId();

  const hasUnsavedChanges = useMemo(
    () =>
      JSON.stringify(account) !== JSON.stringify(savedAccount) ||
      JSON.stringify(notifications) !== JSON.stringify(savedNotifications),
    [account, savedAccount, notifications, savedNotifications]
  );

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedAccount(account);
    setSavedNotifications(notifications);
    setSavedToast(
      "Workspace and notification preferences updated for this session only (database sync is not enabled yet)."
    );
  };

  return (
    <form onSubmit={handleSaveSettings} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#111512] sm:text-lg dark:text-[#F5F5F5]">
            Workspace &amp; Application Settings
          </h2>
          <p className="mt-0.5 text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1]">
            Configure appearance (persisted locally) and session-only workspace
            preferences.
          </p>
        </div>

        <span
          id={statusId}
          role="status"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
            hasUnsavedChanges
              ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-[#EAB308]/35 dark:bg-[#EAB308]/10 dark:text-[#FACC15]"
              : "border-[#9EC61F]/60 bg-[#EBF7B8]/70 text-[#263600] dark:border-[#C6F52A]/35 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              hasUnsavedChanges
                ? "bg-amber-500 dark:bg-[#FACC15]"
                : "bg-[#4D6B00] dark:bg-[#C6F52A]"
            }`}
            aria-hidden="true"
          />
          {hasUnsavedChanges ? "Unsaved session changes" : "Saved for session"}
        </span>
      </div>

      {savedToast && (
        <Toast
          type="info"
          message={savedToast}
          onDismiss={() => setSavedToast(null)}
        />
      )}

      {/* Account Settings */}
      <Card>
        <CardHeader className="flex-row items-center gap-2.5">
          <Sliders className="h-4.5 w-4.5 text-[#4D6B00] dark:text-[#C6F52A]" />
          <div>
            <CardTitle>Workspace Defaults</CardTitle>
            <CardDescription>
              Session-only defaults for your CodeNexa workspace (resets on page
              reload)
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="settings-workspace-name"
              name="workspaceName"
              label="Workspace name"
              value={account.workspaceName}
              onChange={(e) =>
                setAccount((prev) => ({
                  ...prev,
                  workspaceName: e.target.value,
                }))
              }
            />
            <Select
              id="settings-default-language"
              name="defaultLanguage"
              label="Default programming language"
              value={account.defaultLanguage}
              onChange={(e) =>
                setAccount((prev) => ({
                  ...prev,
                  defaultLanguage: e.target.value as AnalysisLanguage,
                }))
              }
              options={ANALYSIS_LANGUAGES.map((lang) => ({
                value: lang,
                label: `${LANGUAGE_DESCRIPTORS[lang].label} (${LANGUAGE_DESCRIPTORS[lang].defaultExtension})`,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="settings-strictness-level"
              name="strictnessLevel"
              label="Analysis strictness preset"
              value={account.strictnessLevel}
              onChange={(e) =>
                setAccount((prev) => ({
                  ...prev,
                  strictnessLevel: e.target
                    .value as WorkspacePreferences["strictnessLevel"],
                }))
              }
              options={[
                {
                  value: "relaxed",
                  label: "Relaxed — Critical & high impact only",
                },
                {
                  value: "standard",
                  label: "Standard — Balanced security & style",
                },
                {
                  value: "strict",
                  label: "Strict — Comprehensive audit rules",
                },
              ]}
            />
          </div>

          <div className="border-t border-[#E6E9E6] pt-2 dark:border-[#292D2A]">
            <Switch
              checked={account.autoFormatSuggestions}
              onChange={(checked) =>
                setAccount((prev) => ({
                  ...prev,
                  autoFormatSuggestions: checked,
                }))
              }
              label="Include formatting & style suggestions"
              description="Surface non-blocking readability and code style recommendations alongside bug findings."
            />
          </div>
        </CardContent>
      </Card>

      {/* Theme Preferences */}
      <Card>
        <CardHeader className="flex-row items-center gap-2.5">
          <Palette className="h-4.5 w-4.5 text-[#4D6B00] dark:text-[#C6F52A]" />
          <div>
            <CardTitle>Theme &amp; Editor Preferences</CardTitle>
            <CardDescription>
              Charcoal &amp; Lime Dark is CodeNexa&apos;s primary theme. Theme
              and editor font size apply and persist immediately in this browser.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2.5 text-xs font-medium text-[#2F3531] sm:text-sm dark:text-[#D6DBD7]">
              Interface Theme
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={theme === "dark"}
                onClick={() => setTheme("dark")}
                className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                  theme === "dark"
                    ? "border-[#C6F52A] bg-[#C6F52A]/[0.06] ring-1 ring-[#C6F52A]"
                    : "border-[#D4D8D5] bg-white hover:border-[#A0A5A1] dark:border-[#292D2A] dark:bg-[#080A09]"
                }`}
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#292D2A] bg-[#080A09] text-[#C6F52A]">
                  <Moon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    Charcoal Dark (Primary)
                  </p>
                  <p className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    Signature CodeNexa charcoal &amp; electric lime
                  </p>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={theme === "light"}
                onClick={() => setTheme("light")}
                className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                  theme === "light"
                    ? "border-[#4D6B00] bg-[#EBF7B8]/50 ring-1 ring-[#4D6B00]"
                    : "border-[#D4D8D5] bg-white hover:border-[#A0A5A1] dark:border-[#292D2A] dark:bg-[#080A09]"
                }`}
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D4D8D5] bg-[#F6F7F6] text-amber-600">
                  <Sun className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    Light Mode
                  </p>
                  <p className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
                    High-contrast neutral daylight workspace
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="max-w-xs">
            <Select
              id="settings-editor-font-size"
              name="editorFontSize"
              label="Code editor font size"
              value={String(editorFontSize)}
              onChange={(e) =>
                setEditorFontSize(Number(e.target.value) as EditorFontSize)
              }
              options={[
                { value: "12", label: "12px — Compact" },
                { value: "14", label: "14px — Default" },
                { value: "16", label: "16px — Comfortable" },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Notification Preferences */}
      <Card>
        <CardHeader className="flex-row items-center gap-2.5">
          <Bell className="h-4.5 w-4.5 text-[#4D6B00] dark:text-[#C6F52A]" />
          <div>
            <CardTitle>Notification Preferences</CardTitle>
            <CardDescription>
              Session-only preview of alert toggles (email delivery is not yet
              active)
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-[#E6E9E6] dark:divide-[#292D2A]">
          <Switch
            checked={notifications.reviewCompleted}
            onChange={(checked) =>
              setNotifications((prev) => ({
                ...prev,
                reviewCompleted: checked,
              }))
            }
            label="Review completion alerts"
            description="Notify when static analysis and AI review results are ready."
          />
          <Switch
            checked={notifications.criticalIssues}
            onChange={(checked) =>
              setNotifications((prev) => ({
                ...prev,
                criticalIssues: checked,
              }))
            }
            label="Critical security issue alerts"
            description="Highlight high-severity security vulnerabilities immediately."
          />
          <Switch
            checked={notifications.weeklyDigest}
            onChange={(checked) =>
              setNotifications((prev) => ({ ...prev, weeklyDigest: checked }))
            }
            label="Weekly code quality digest"
            description="Receive a summary of average scores and recurring issue trends."
          />
          <Switch
            checked={notifications.emailChannel}
            onChange={(checked) =>
              setNotifications((prev) => ({ ...prev, emailChannel: checked }))
            }
            label="Email delivery"
            description="Send selected alerts to your account email address."
          />
          <Switch
            checked={notifications.inAppChannel}
            onChange={(checked) =>
              setNotifications((prev) => ({ ...prev, inAppChannel: checked }))
            }
            label="In-app notification bell"
            description="Display alerts inside the CodeNexa dashboard header."
          />
        </CardContent>
        <CardFooter>
          <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
            {hasUnsavedChanges
              ? "You have unsaved changes (session-only; not persisted to database)."
              : "All workspace & notification toggles saved for this session."}
          </span>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!hasUnsavedChanges}
          >
            <Save className="h-4 w-4" />
            Save Session Preferences
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
