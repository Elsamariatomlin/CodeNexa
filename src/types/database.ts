export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          avatar_url: string | null;
          role: string;
          organization: string;
          bio: string;
          location: string;
          preferred_language: "javascript" | "python";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email: string;
          avatar_url?: string | null;
          role?: string;
          organization?: string;
          bio?: string;
          location?: string;
          preferred_language?: "javascript" | "python";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          avatar_url?: string | null;
          role?: string;
          organization?: string;
          bio?: string;
          location?: string;
          preferred_language?: "javascript" | "python";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          project_name: string;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          project_name: string;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          project_name?: string;
          description?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          id: string;
          user_id: string;
          project_id: string | null;
          review_type: string;
          overall_score: number | null;
          summary: string | null;
          status:
            | "pending"
            | "in_progress"
            | "completed"
            | "needs_attention"
            | "failed";
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          project_id?: string | null;
          review_type?: string;
          overall_score?: number | null;
          summary?: string | null;
          status?:
            | "pending"
            | "in_progress"
            | "completed"
            | "needs_attention"
            | "failed";
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          project_id?: string | null;
          review_type?: string;
          overall_score?: number | null;
          summary?: string | null;
          status?:
            | "pending"
            | "in_progress"
            | "completed"
            | "needs_attention"
            | "failed";
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      review_findings: {
        Row: {
          id: string;
          review_id: string;
          severity: "critical" | "high" | "medium" | "low" | "warning" | "info";
          issue: string;
          explanation: string;
          suggested_fix: string | null;
          file_name: string | null;
          line_number: number | null;
          column_number: number | null;
          rule_id: string | null;
          source: "static" | "ai";
          created_at: string;
        };
        Insert: {
          id?: string;
          review_id: string;
          severity: "critical" | "high" | "medium" | "low" | "warning" | "info";
          issue: string;
          explanation?: string;
          suggested_fix?: string | null;
          file_name?: string | null;
          line_number?: number | null;
          column_number?: number | null;
          rule_id?: string | null;
          source?: "static" | "ai";
          created_at?: string;
        };
        Update: {
          id?: string;
          review_id?: string;
          severity?:
            | "critical"
            | "high"
            | "medium"
            | "low"
            | "warning"
            | "info";
          issue?: string;
          explanation?: string;
          suggested_fix?: string | null;
          file_name?: string | null;
          line_number?: number | null;
          column_number?: number | null;
          rule_id?: string | null;
          source?: "static" | "ai";
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_findings_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      code_submissions: {
        Row: {
          id: string;
          user_id: string;
          project_id: string | null;
          review_id: string | null;
          file_name: string;
          source_code: string;
          submission_method: "paste" | "upload";
          declared_language:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css"
            | null;
          detected_language:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css";
          language_source: "user" | "extension" | "content_heuristic";
          file_size_bytes: number;
          line_count: number;
          content_sha256: string;
          analysis_status:
            | "pending"
            | "analyzing"
            | "completed"
            | "partial"
            | "unsupported"
            | "failed";
          analyzer_engine: string;
          engine_status: "full" | "basic" | "unavailable";
          quality_score: number | null;
          error_count: number;
          warning_count: number;
          info_count: number;
          analysis_duration_ms: number | null;
          analysis_results: Json;
          summary: string | null;
          created_at: string;
          analyzed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          project_id?: string | null;
          review_id?: string | null;
          file_name: string;
          source_code: string;
          submission_method: "paste" | "upload";
          declared_language?:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css"
            | null;
          detected_language:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css";
          language_source?: "user" | "extension" | "content_heuristic";
          file_size_bytes: number;
          line_count: number;
          content_sha256: string;
          analysis_status?:
            | "pending"
            | "analyzing"
            | "completed"
            | "partial"
            | "unsupported"
            | "failed";
          analyzer_engine?: string;
          engine_status?: "full" | "basic" | "unavailable";
          quality_score?: number | null;
          error_count?: number;
          warning_count?: number;
          info_count?: number;
          analysis_duration_ms?: number | null;
          analysis_results?: Json;
          summary?: string | null;
          created_at?: string;
          analyzed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          project_id?: string | null;
          review_id?: string | null;
          file_name?: string;
          source_code?: string;
          submission_method?: "paste" | "upload";
          declared_language?:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css"
            | null;
          detected_language?:
            | "javascript"
            | "typescript"
            | "python"
            | "java"
            | "c"
            | "cpp"
            | "html"
            | "css";
          language_source?: "user" | "extension" | "content_heuristic";
          file_size_bytes?: number;
          line_count?: number;
          content_sha256?: string;
          analysis_status?:
            | "pending"
            | "analyzing"
            | "completed"
            | "partial"
            | "unsupported"
            | "failed";
          analyzer_engine?: string;
          engine_status?: "full" | "basic" | "unavailable";
          quality_score?: number | null;
          error_count?: number;
          warning_count?: number;
          info_count?: number;
          analysis_duration_ms?: number | null;
          analysis_results?: Json;
          summary?: string | null;
          created_at?: string;
          analyzed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "code_submissions_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "code_submissions_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];
export type ProjectRow = Database["public"]["Tables"]["projects"]["Row"];
export type ReviewRow = Database["public"]["Tables"]["reviews"]["Row"];
export type ReviewFindingRow =
  Database["public"]["Tables"]["review_findings"]["Row"];
export type CodeSubmissionRow =
  Database["public"]["Tables"]["code_submissions"]["Row"];
export type CodeSubmissionInsert =
  Database["public"]["Tables"]["code_submissions"]["Insert"];
