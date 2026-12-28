import React from "react";
import { Sparkles, CheckCircle2, ShieldAlert, Info } from "lucide-react";
import { SupportedLanguage } from "@/types";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface MockAnalysisPreviewProps {
  fileName: string;
  language: SupportedLanguage;
  lineCount: number;
  hasRun: boolean;
}

export function MockAnalysisPreview({
  fileName,
  language,
  lineCount,
  hasRun,
}: MockAnalysisPreviewProps) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>Analysis Output</CardTitle>
          <CardDescription>
            Static checks &amp; AI review findings panel
          </CardDescription>
        </div>
        <Badge variant="primary">Preview UI</Badge>
      </CardHeader>

      <CardContent>
        {!hasRun ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#6E7470] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#C6F52A]">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="mt-3.5 text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
              Ready to inspect your code
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
              Paste or upload a{" "}
              {language === "javascript" ? "JavaScript" : "Python"} file and
              click <strong>Analyze Code</strong> to preview the diagnostic
              output layout.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border border-[#C6F52A]/35 bg-[#EBF7B8]/50 p-3.5 text-xs text-[#263600] dark:border-[#C6F52A]/30 dark:bg-[#C6F52A]/10 dark:text-[#C6F52A]">
              <div className="flex items-center gap-1.5 font-semibold">
                <Info className="h-3.5 w-3.5" />
                UI Preview — Mock Response
              </div>
              <p className="mt-1 leading-relaxed opacity-90">
                Live static analysis and AI review pipelines connect in Phase
                3+. Below is a representative output structure for{" "}
                <span className="font-mono font-semibold">{fileName}</span>.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                  Preview Quality Score
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#4D6B00] dark:text-[#C6F52A]">
                  86 / 100
                </p>
              </div>
              <div className="rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3 dark:border-[#292D2A] dark:bg-[#080A09]">
                <p className="text-[11px] font-medium text-[#5E645F] dark:text-[#A0A5A1]">
                  Lines Inspected
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#111512] dark:text-[#F5F5F5]">
                  {lineCount}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Sample Diagnostic Cards
              </p>

              <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3 text-xs dark:border-[#EAB308]/30 dark:bg-[#EAB308]/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 dark:text-[#FACC15]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Input boundary validation
                  </span>
                  <Badge variant="warning">Warning</Badge>
                </div>
                <p className="mt-1 text-[#525853] dark:text-[#A0A5A1]">
                  Validate external inputs and environment variables explicitly
                  before executing downstream operations.
                </p>
              </div>

              <div className="rounded-md border border-[#C6F52A]/35 bg-[#EBF7B8]/40 p-3 text-xs dark:border-[#C6F52A]/30 dark:bg-[#C6F52A]/[0.07]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#263600] dark:text-[#C6F52A]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Readable function structure
                  </span>
                  <Badge variant="primary">Passed</Badge>
                </div>
                <p className="mt-1 text-[#525853] dark:text-[#A0A5A1]">
                  Modular control flow detected with clear naming conventions
                  for {language === "javascript" ? "JavaScript" : "Python"}.
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
