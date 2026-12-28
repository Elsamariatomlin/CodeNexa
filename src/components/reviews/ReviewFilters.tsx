"use client";

import React from "react";
import { RotateCcw, Search } from "lucide-react";
import { ReviewStatus, SupportedLanguage } from "@/types";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";

export type ReviewSortOption = "newest" | "score_desc" | "score_asc" | "issues_desc";

interface ReviewFiltersProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  languageFilter: "all" | SupportedLanguage;
  onLanguageChange: (val: "all" | SupportedLanguage) => void;
  statusFilter: "all" | ReviewStatus;
  onStatusChange: (val: "all" | ReviewStatus) => void;
  sortBy: ReviewSortOption;
  onSortChange: (val: ReviewSortOption) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export function ReviewFilters({
  searchQuery,
  onSearchChange,
  languageFilter,
  onLanguageChange,
  statusFilter,
  onStatusChange,
  sortBy,
  onSortChange,
  onResetFilters,
  hasActiveFilters,
}: ReviewFiltersProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
      <div className="sm:col-span-2 lg:col-span-4">
        <Input
          aria-label="Search reviews"
          placeholder="Search by file name, title, or summary..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
      </div>

      <div className="lg:col-span-2">
        <Select
          aria-label="Filter by programming language"
          value={languageFilter}
          onChange={(e) =>
            onLanguageChange(e.target.value as "all" | SupportedLanguage)
          }
          options={[
            { value: "all", label: "All Languages" },
            { value: "javascript", label: "JavaScript" },
            { value: "python", label: "Python" },
          ]}
        />
      </div>

      <div className="lg:col-span-3">
        <Select
          aria-label="Filter by review status"
          value={statusFilter}
          onChange={(e) =>
            onStatusChange(e.target.value as "all" | ReviewStatus)
          }
          options={[
            { value: "all", label: "All Statuses" },
            { value: "completed", label: "Completed" },
            { value: "needs_attention", label: "Needs Attention" },
            { value: "in_progress", label: "In Progress" },
          ]}
        />
      </div>

      <div className="flex items-center gap-2 lg:col-span-3">
        <div className="flex-1">
          <Select
            aria-label="Sort reviews"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as ReviewSortOption)}
            options={[
              { value: "newest", label: "Newest First" },
              { value: "score_desc", label: "Highest Score" },
              { value: "score_asc", label: "Lowest Score" },
              { value: "issues_desc", label: "Most Issues" },
            ]}
          />
        </div>
        {hasActiveFilters && (
          <Button
            variant="outline"
            size="md"
            onClick={onResetFilters}
            title="Clear filters"
            aria-label="Clear filters"
            className="h-10 shrink-0 px-3"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
