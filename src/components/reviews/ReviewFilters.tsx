"use client";

import React from "react";
import { RotateCcw, Search } from "lucide-react";
import {
  ANALYSIS_LANGUAGES,
  AnalysisLanguage,
  AnalysisStatus,
  LANGUAGE_DESCRIPTORS,
} from "@/lib/analysis/types";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";

export type ReviewSortOption =
  | "newest"
  | "oldest"
  | "score_desc"
  | "score_asc"
  | "issues_desc";

export type ReviewAiFilter = "all" | "with_ai" | "static_only";

interface ReviewFiltersProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  languageFilter: "all" | AnalysisLanguage;
  onLanguageChange: (val: "all" | AnalysisLanguage) => void;
  statusFilter: "all" | AnalysisStatus;
  onStatusChange: (val: "all" | AnalysisStatus) => void;
  aiFilter: ReviewAiFilter;
  onAiFilterChange: (val: ReviewAiFilter) => void;
  dateFrom: string;
  onDateFromChange: (val: string) => void;
  dateTo: string;
  onDateToChange: (val: string) => void;
  sortBy: ReviewSortOption;
  onSortChange: (val: ReviewSortOption) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

const LANGUAGE_OPTIONS = [
  { value: "all", label: "All Languages" },
  ...ANALYSIS_LANGUAGES.map((lang) => ({
    value: lang,
    label: LANGUAGE_DESCRIPTORS[lang].label,
  })),
];

const STATUS_OPTIONS: { value: "all" | AnalysisStatus; label: string }[] = [
  { value: "all", label: "All Statuses" },
  { value: "completed", label: "Completed" },
  { value: "partial", label: "Partial (Basic)" },
  { value: "failed", label: "Failed" },
  { value: "unsupported", label: "Unsupported" },
  { value: "analyzing", label: "Analyzing" },
  { value: "pending", label: "Pending" },
];

export function ReviewFilters({
  searchQuery,
  onSearchChange,
  languageFilter,
  onLanguageChange,
  statusFilter,
  onStatusChange,
  aiFilter,
  onAiFilterChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  sortBy,
  onSortChange,
  onResetFilters,
  hasActiveFilters,
}: ReviewFiltersProps) {
  return (
    <div className="space-y-3 rounded-lg border border-[#DCDFD9] bg-white p-3.5 dark:border-[#292D2A] dark:bg-[#0D100E]">
      {/* Row 1: Search, Language, Status, AI Filter, Sort */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-4">
          <Input
            id="history-search-filename"
            name="search"
            aria-label="Search reviews by filename"
            placeholder="Search by file name..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            id="history-filter-language"
            name="language"
            aria-label="Filter by programming language"
            value={languageFilter}
            onChange={(e) =>
              onLanguageChange(e.target.value as "all" | AnalysisLanguage)
            }
            options={LANGUAGE_OPTIONS}
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            id="history-filter-status"
            name="status"
            aria-label="Filter by review status"
            value={statusFilter}
            onChange={(e) =>
              onStatusChange(e.target.value as "all" | AnalysisStatus)
            }
            options={STATUS_OPTIONS}
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            id="history-filter-ai"
            name="aiFilter"
            aria-label="Filter by AI review availability"
            value={aiFilter}
            onChange={(e) =>
              onAiFilterChange(e.target.value as ReviewAiFilter)
            }
            options={[
              { value: "all", label: "Static + AI" },
              { value: "with_ai", label: "AI Reviewed" },
              { value: "static_only", label: "Static Only" },
            ]}
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            id="history-sort-by"
            name="sortBy"
            aria-label="Sort reviews"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as ReviewSortOption)}
            options={[
              { value: "newest", label: "Newest First" },
              { value: "oldest", label: "Oldest First" },
              { value: "score_desc", label: "Highest Score" },
              { value: "score_asc", label: "Lowest Score" },
              { value: "issues_desc", label: "Most Issues" },
            ]}
          />
        </div>
      </div>

      {/* Row 2: Date Range & Clear */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E9E6] pt-3 dark:border-[#292D2A]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E645F] dark:text-[#A0A5A1]">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6E7470]">
            Date Range
          </span>
          <input
            id="history-date-from"
            name="dateFrom"
            type="date"
            aria-label="Filter from date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => onDateFromChange(e.target.value)}
            className="rounded-md border border-[#D4D8D5] bg-white px-2.5 py-1.5 font-mono text-xs text-[#111512] focus:border-[#C6F52A] focus:outline-none focus:ring-1 focus:ring-[#C6F52A] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5]"
          />
          <span className="text-[#6E7470]">to</span>
          <input
            id="history-date-to"
            name="dateTo"
            type="date"
            aria-label="Filter to date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => onDateToChange(e.target.value)}
            className="rounded-md border border-[#D4D8D5] bg-white px-2.5 py-1.5 font-mono text-xs text-[#111512] focus:border-[#C6F52A] focus:outline-none focus:ring-1 focus:ring-[#C6F52A] dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5]"
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="outline"
            size="sm"
            onClick={onResetFilters}
            aria-label="Clear all filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Filters
          </Button>
        )}
      </div>
    </div>
  );
}
