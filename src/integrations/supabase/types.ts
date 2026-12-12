export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      _mig_log: {
        Row: {
          at: string | null
          chunk: string | null
          err: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          at?: string | null
          chunk?: string | null
          err?: string | null
          id?: number
        }
        Update: {
          at?: string | null
          chunk?: string | null
          err?: string | null
          id?: number
        }
        Relationships: []
      }
      admin_ai_keys: {
        Row: {
          api_key: string
          preferred_model: string | null
          provider: string
          purpose: string
          slot: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          api_key: string
          preferred_model?: string | null
          provider: string
          purpose?: string
          slot?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          api_key?: string
          preferred_model?: string | null
          provider?: string
          purpose?: string
          slot?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      admin_ai_model_limits: {
        Row: {
          api_model_id: string | null
          cooldown_seconds: number
          created_at: string
          enabled: boolean
          label: string
          last_error: string | null
          last_error_at: string | null
          max_concurrent: number
          model_id: string
          rpd: number
          rpm: number
          smooth_pacing: boolean
          sort_order: number
          supports_vision: boolean
          updated_at: string
          updated_by: string | null
          use_json_mime: boolean
        }
        ComputedFields: never
        Insert: {
          api_model_id?: string | null
          cooldown_seconds?: number
          created_at?: string
          enabled?: boolean
          label: string
          last_error?: string | null
          last_error_at?: string | null
          max_concurrent?: number
          model_id: string
          rpd?: number
          rpm?: number
          smooth_pacing?: boolean
          sort_order?: number
          supports_vision?: boolean
          updated_at?: string
          updated_by?: string | null
          use_json_mime?: boolean
        }
        Update: {
          api_model_id?: string | null
          cooldown_seconds?: number
          created_at?: string
          enabled?: boolean
          label?: string
          last_error?: string | null
          last_error_at?: string | null
          max_concurrent?: number
          model_id?: string
          rpd?: number
          rpm?: number
          smooth_pacing?: boolean
          sort_order?: number
          supports_vision?: boolean
          updated_at?: string
          updated_by?: string | null
          use_json_mime?: boolean
        }
        Relationships: []
      }
      admin_data_exports: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          created_at: string
          details: Json | null
          id: string
          record_count: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          record_count?: number
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          record_count?: number
        }
        Relationships: []
      }
      admin_hub_layout: {
        Row: {
          created_at: string
          id: boolean
          layout: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          layout?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: boolean
          layout?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      aio_cards: {
        Row: {
          back: string
          created_at: string
          front: string
          id: string
          lecture_id: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back: string
          created_at?: string
          front: string
          id?: string
          lecture_id: string
          sort_order?: number
          user_id: string
        }
        Update: {
          back?: string
          created_at?: string
          front?: string
          id?: string
          lecture_id?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aio_cards_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lq_lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      aio_summaries: {
        Row: {
          created_at: string
          guide_md: string
          id: string
          lecture_id: string
          short_md: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guide_md?: string
          id?: string
          lecture_id: string
          short_md?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          guide_md?: string
          id?: string
          lecture_id?: string
          short_md?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aio_summaries_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: true
            referencedRelation: "lq_lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_audiences: {
        Row: {
          announcement_id: string
          group_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          group_id: string
        }
        Update: {
          announcement_id?: string
          group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_audiences_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "site_announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_audiences_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "user_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_events: {
        Row: {
          announcement_id: string
          created_at: string
          id: string
          kind: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          created_at?: string
          id?: string
          kind: string
          user_id?: string | null
        }
        Update: {
          announcement_id?: string
          created_at?: string
          id?: string
          kind?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "announcement_events_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_seen: {
        Row: {
          announcement_id: string
          clicked: boolean
          last_seen_at: string
          seen_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          clicked?: boolean
          last_seen_at?: string
          seen_count?: number
          user_id: string
        }
        Update: {
          announcement_id?: string
          clicked?: boolean
          last_seen_at?: string
          seen_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_seen_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "site_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          accent: string | null
          audience: string
          body: string | null
          confetti: boolean
          countdown_to: string | null
          created_at: string
          created_by: string | null
          emoji: string | null
          ends_at: string | null
          eyebrow: string | null
          frequency: string
          id: string
          image_url: string | null
          layout: string
          name: string
          pages: NonNullable<Json>
          primary_href: string | null
          primary_label: string | null
          priority: number
          secondary_href: string | null
          secondary_label: string | null
          starts_at: string | null
          status: string
          theme: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent?: string | null
          audience?: string
          body?: string | null
          confetti?: boolean
          countdown_to?: string | null
          created_at?: string
          created_by?: string | null
          emoji?: string | null
          ends_at?: string | null
          eyebrow?: string | null
          frequency?: string
          id?: string
          image_url?: string | null
          layout?: string
          name?: string
          pages?: NonNullable<Json>
          primary_href?: string | null
          primary_label?: string | null
          priority?: number
          secondary_href?: string | null
          secondary_label?: string | null
          starts_at?: string | null
          status?: string
          theme?: string
          title?: string
          updated_at?: string
        }
        Update: {
          accent?: string | null
          audience?: string
          body?: string | null
          confetti?: boolean
          countdown_to?: string | null
          created_at?: string
          created_by?: string | null
          emoji?: string | null
          ends_at?: string | null
          eyebrow?: string | null
          frequency?: string
          id?: string
          image_url?: string | null
          layout?: string
          name?: string
          pages?: NonNullable<Json>
          primary_href?: string | null
          primary_label?: string | null
          priority?: number
          secondary_href?: string | null
          secondary_label?: string | null
          starts_at?: string | null
          status?: string
          theme?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      archive_chunks: {
        Row: {
          attempts: number
          chunk_index: number
          chunk_text: string
          created_at: string
          error: string | null
          id: string
          job_id: string
          page_from: number
          page_to: number
          question_blocks: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chunk_index: number
          chunk_text?: string
          created_at?: string
          error?: string | null
          id?: string
          job_id: string
          page_from: number
          page_to: number
          question_blocks?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          chunk_index?: number
          chunk_text?: string
          created_at?: string
          error?: string | null
          id?: string
          job_id?: string
          page_from?: number
          page_to?: number
          question_blocks?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "archive_chunks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "archive_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      archive_jobs: {
        Row: {
          chunks_done: number
          chunks_total: number
          created_at: string
          error: string | null
          id: string
          lease_until: string | null
          pdf_name: string
          questions_found: number
          questions_solved: number
          status: string
          subject: string
          subtopic: string
          total_pages: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chunks_done?: number
          chunks_total?: number
          created_at?: string
          error?: string | null
          id?: string
          lease_until?: string | null
          pdf_name: string
          questions_found?: number
          questions_solved?: number
          status?: string
          subject: string
          subtopic?: string
          total_pages?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          chunks_done?: number
          chunks_total?: number
          created_at?: string
          error?: string | null
          id?: string
          lease_until?: string | null
          pdf_name?: string
          questions_found?: number
          questions_solved?: number
          status?: string
          subject?: string
          subtopic?: string
          total_pages?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      book_bookmarks: {
        Row: {
          book_id: string
          created_at: string
          page: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          page: number
          user_id?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          page?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_bookmarks_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_bookmarks_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_categories: {
        Row: {
          color: string
          created_at: string
          icon: string
          id: string
          name_ar: string
          name_en: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          name_ar: string
          name_en: string
          sort?: number
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          name_ar?: string
          name_en?: string
          sort?: number
        }
        Relationships: []
      }
      book_daily: {
        Row: {
          book_id: string
          day: string
          favorites: number
          ratings: number
          reads: number
          views: number
        }
        ComputedFields: never
        Insert: {
          book_id: string
          day: string
          favorites?: number
          ratings?: number
          reads?: number
          views?: number
        }
        Update: {
          book_id?: string
          day?: string
          favorites?: number
          ratings?: number
          reads?: number
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "book_daily_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_daily_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_editorial: {
        Row: {
          book_id: string
          context: string
          created_at: string
          ends_at: string | null
          id: string
          kind: string
          position: number
          starts_at: string | null
        }
        ComputedFields: never
        Insert: {
          book_id: string
          context: string
          created_at?: string
          ends_at?: string | null
          id?: string
          kind: string
          position?: number
          starts_at?: string | null
        }
        Update: {
          book_id?: string
          context?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          kind?: string
          position?: number
          starts_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "book_editorial_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_editorial_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_events: {
        Row: {
          book_id: string
          created_at: string
          day: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          day?: string
          kind: string
          user_id?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          day?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_events_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_events_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_favorites: {
        Row: {
          book_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_favorites_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_favorites_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_file_trash: {
        Row: {
          bucket: string
          created_at: string
          id: string
          path: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          path: string
          reason?: string
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          path?: string
          reason?: string
        }
        Relationships: []
      }
      book_highlights: {
        Row: {
          book_id: string
          color: string
          created_at: string
          end_at: number
          id: string
          note: string | null
          page: number
          quote: string
          start_at: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          color?: string
          created_at?: string
          end_at: number
          id?: string
          note?: string | null
          page: number
          quote: string
          start_at: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          color?: string
          created_at?: string
          end_at?: number
          id?: string
          note?: string | null
          page?: number
          quote?: string
          start_at?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_highlights_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_highlights_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_imports: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          on_duplicate: string
          result: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name?: string
          id: string
          on_duplicate?: string
          result?: Json | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          on_duplicate?: string
          result?: Json | null
        }
        Relationships: []
      }
      book_manifests: {
        Row: {
          book_id: string
          dir: string
          outline: NonNullable<Json>
          pages: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          book_id: string
          dir?: string
          outline?: NonNullable<Json>
          pages: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          book_id?: string
          dir?: string
          outline?: NonNullable<Json>
          pages?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "book_manifests_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: true
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_manifests_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: true
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_pages: {
        Row: {
          book_id: string
          color: string | null
          created_at: string
          fts: unknown
          has_text: boolean | null
          height: number
          image_path: string
          mid_path: string | null
          page: number
          runs: NonNullable<Json>
          text: string
          thumb_path: string | null
          thumbhash: string | null
          width: number
          zoom_path: string | null
        }
        ComputedFields: never
        Insert: {
          book_id: string
          color?: string | null
          created_at?: string
          fts?: never
          has_text?: never
          height: number
          image_path: string
          mid_path?: string | null
          page: number
          runs?: NonNullable<Json>
          text?: string
          thumb_path?: string | null
          thumbhash?: string | null
          width: number
          zoom_path?: string | null
        }
        Update: {
          book_id?: string
          color?: string | null
          created_at?: string
          fts?: never
          has_text?: never
          height?: number
          image_path?: string
          mid_path?: string | null
          page?: number
          runs?: NonNullable<Json>
          text?: string
          thumb_path?: string | null
          thumbhash?: string | null
          width?: number
          zoom_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "book_pages_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_pages_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_ratings: {
        Row: {
          book_id: string
          created_at: string
          rating: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          rating: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_ratings_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_ratings_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_reading_progress: {
        Row: {
          book_id: string
          page: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          page: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          page?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_reading_progress_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_reading_progress_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_secondary_categories: {
        Row: {
          book_id: string
          category_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          category_id: string
        }
        Update: {
          book_id?: string
          category_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_secondary_categories_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_secondary_categories_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_secondary_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "book_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      book_shelf_items: {
        Row: {
          book_id: string
          position: number
          shelf_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          position?: number
          shelf_id: string
        }
        Update: {
          book_id?: string
          position?: number
          shelf_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_shelf_items_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_shelf_items_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_shelf_items_shelf_id_fkey"
            columns: ["shelf_id"]
            isOneToOne: false
            referencedRelation: "book_shelves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_shelf_items_shelf_id_fkey"
            columns: ["shelf_id"]
            isOneToOne: false
            referencedRelation: "book_shelves_now"
            referencedColumns: ["id"]
          },
        ]
      }
      book_shelves: {
        Row: {
          created_at: string
          ends_at: string | null
          id: string
          name_ar: string
          name_en: string
          sort: number
          starts_at: string | null
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at?: string | null
          id?: string
          name_ar: string
          name_en: string
          sort?: number
          starts_at?: string | null
          visible?: boolean
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          id?: string
          name_ar?: string
          name_en?: string
          sort?: number
          starts_at?: string | null
          visible?: boolean
        }
        Relationships: []
      }
      book_stats: {
        Row: {
          book_id: string
          favorite_count: number
          rating_count: number
          rating_sum: number
          reads: number
          views: number
        }
        ComputedFields: never
        Insert: {
          book_id: string
          favorite_count?: number
          rating_count?: number
          rating_sum?: number
          reads?: number
          views?: number
        }
        Update: {
          book_id?: string
          favorite_count?: number
          rating_count?: number
          rating_sum?: number
          reads?: number
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "book_stats_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: true
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_stats_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: true
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_study_requests: {
        Row: {
          action: string
          book_id: string | null
          created_at: string
          page: number
          quota_group: string
          request_id: string
          selection_len: number
          user_book_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          book_id?: string | null
          created_at?: string
          page: number
          quota_group: string
          request_id: string
          selection_len?: number
          user_book_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          book_id?: string | null
          created_at?: string
          page?: number
          quota_group?: string
          request_id?: string
          selection_len?: number
          user_book_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_study_requests_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_study_requests_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_study_requests_user_book_id_fkey"
            columns: ["user_book_id"]
            isOneToOne: false
            referencedRelation: "user_books"
            referencedColumns: ["id"]
          },
        ]
      }
      book_tag_links: {
        Row: {
          book_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          tag_id: string
        }
        Update: {
          book_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_tag_links_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "book_featured_now"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_tag_links_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_tag_links_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "book_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      book_tags: {
        Row: {
          created_at: string
          id: string
          name_ar: string
          name_en: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name_ar: string
          name_en: string
        }
        Update: {
          created_at?: string
          id?: string
          name_ar?: string
          name_en?: string
        }
        Relationships: []
      }
      books: {
        Row: {
          alt_title: string
          author: string
          category_id: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          description: string
          featured: boolean
          featured_from: string | null
          featured_until: string | null
          file_path: string | null
          id: string
          import_key: string | null
          isbn: string | null
          language: string
          level: string
          page_count: number | null
          pages: number | null
          prepared_at: string | null
          published: boolean
          rights_checked: boolean
          search_doc: unknown
          search_name: string
          sort: number
          status: string
          title: string
          updated_at: string
          year: number | null
          book_card: Json | null
          book_publish_issues: string[] | null
        }
        ComputedFields: "book_card" | "book_publish_issues"
        Insert: {
          alt_title?: string
          author?: string
          category_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          featured?: boolean
          featured_from?: string | null
          featured_until?: string | null
          file_path?: string | null
          id?: string
          import_key?: string | null
          isbn?: string | null
          language?: string
          level?: string
          page_count?: number | null
          pages?: number | null
          prepared_at?: string | null
          published?: boolean
          rights_checked?: boolean
          search_doc?: unknown
          search_name?: string
          sort?: number
          status?: string
          title: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          alt_title?: string
          author?: string
          category_id?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          featured?: boolean
          featured_from?: string | null
          featured_until?: string | null
          file_path?: string | null
          id?: string
          import_key?: string | null
          isbn?: string | null
          language?: string
          level?: string
          page_count?: number | null
          pages?: number | null
          prepared_at?: string | null
          published?: boolean
          rights_checked?: boolean
          search_doc?: unknown
          search_name?: string
          sort?: number
          status?: string
          title?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "books_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "book_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      card_flags: {
        Row: {
          card_id: string
          created_at: string
          id: string
          language: string | null
          note: string
          sub_subject: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          language?: string | null
          note?: string
          sub_subject?: string
          subject?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          language?: string | null
          note?: string
          sub_subject?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_flags_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      card_reviews: {
        Row: {
          card_id: string
          created_at: string
          difficulty: number | null
          due_at: string
          ease: number
          id: string
          interval_days: number
          language: string | null
          lapses: number
          last_grade: number | null
          last_review_at: string | null
          leech: boolean
          reps: number
          stability: number | null
          state: string
          step: number
          sub_subject: string
          subject: string
          suspended: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          difficulty?: number | null
          due_at?: string
          ease?: number
          id?: string
          interval_days?: number
          language?: string | null
          lapses?: number
          last_grade?: number | null
          last_review_at?: string | null
          leech?: boolean
          reps?: number
          stability?: number | null
          state?: string
          step?: number
          sub_subject?: string
          subject?: string
          suspended?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          difficulty?: number | null
          due_at?: string
          ease?: number
          id?: string
          interval_days?: number
          language?: string | null
          lapses?: number
          last_grade?: number | null
          last_review_at?: string | null
          leech?: boolean
          reps?: number
          stability?: number | null
          state?: string
          step?: number
          sub_subject?: string
          subject?: string
          suspended?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_reviews_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      content_consents: {
        Row: {
          accepted_at: string
          ip: string | null
          scope: string
          ua: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          ip?: string | null
          scope?: string
          ua?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          ip?: string | null
          scope?: string
          ua?: string | null
          user_id?: string
        }
        Relationships: []
      }
      content_events: {
        Row: {
          context: string | null
          created_at: string
          id: string
          ip: string | null
          kind: string
          meta: NonNullable<Json>
          ua: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          context?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          kind: string
          meta?: NonNullable<Json>
          ua?: string | null
          user_id: string
        }
        Update: {
          context?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          kind?: string
          meta?: NonNullable<Json>
          ua?: string | null
          user_id?: string
        }
        Relationships: []
      }
      courses: {
        Row: {
          admin_only: boolean
          badge: string | null
          badge_color: string | null
          badge_expires_at: string | null
          category: string
          compare_at_price: number | null
          created_at: string
          created_by: string | null
          currency: string
          discount_active: boolean
          discount_ends_at: string | null
          exam_type: string
          id: string
          image_url: string | null
          intro_free: boolean
          intro_video_storage_path: string | null
          intro_video_url: string | null
          kind: string
          paddle_price_id: string | null
          price: number
          published: boolean
          questions_count_final: number
          questions_count_mid: number
          show_on_home: boolean
          subjects_count: number
          title: string
          university_id: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          admin_only?: boolean
          badge?: string | null
          badge_color?: string | null
          badge_expires_at?: string | null
          category?: string
          compare_at_price?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          discount_active?: boolean
          discount_ends_at?: string | null
          exam_type?: string
          id?: string
          image_url?: string | null
          intro_free?: boolean
          intro_video_storage_path?: string | null
          intro_video_url?: string | null
          kind?: string
          paddle_price_id?: string | null
          price?: number
          published?: boolean
          questions_count_final?: number
          questions_count_mid?: number
          show_on_home?: boolean
          subjects_count?: number
          title: string
          university_id: string
          updated_at?: string
          year: number
        }
        Update: {
          admin_only?: boolean
          badge?: string | null
          badge_color?: string | null
          badge_expires_at?: string | null
          category?: string
          compare_at_price?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          discount_active?: boolean
          discount_ends_at?: string | null
          exam_type?: string
          id?: string
          image_url?: string | null
          intro_free?: boolean
          intro_video_storage_path?: string | null
          intro_video_url?: string | null
          kind?: string
          paddle_price_id?: string | null
          price?: number
          published?: boolean
          questions_count_final?: number
          questions_count_mid?: number
          show_on_home?: boolean
          subjects_count?: number
          title?: string
          university_id?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      customer_payment_methods: {
        Row: {
          card_brand: string
          card_exp_month: number | null
          card_exp_year: number | null
          card_last4: string
          cardholder_name: string | null
          created_at: string
          environment: string
          id: string
          is_default: boolean | null
          paddle_customer_id: string | null
          paddle_payment_method_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_brand?: string
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4: string
          cardholder_name?: string | null
          created_at?: string
          environment?: string
          id?: string
          is_default?: boolean | null
          paddle_customer_id?: string | null
          paddle_payment_method_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          card_brand?: string
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4?: string
          cardholder_name?: string | null
          created_at?: string
          environment?: string
          id?: string
          is_default?: boolean | null
          paddle_customer_id?: string | null
          paddle_payment_method_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      de_attempts: {
        Row: {
          correct: boolean
          created_at: string
          id: string
          item_id: string
          mode: string
          score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct?: boolean
          created_at?: string
          id?: string
          item_id: string
          mode?: string
          score?: number
          user_id: string
        }
        Update: {
          correct?: boolean
          created_at?: string
          id?: string
          item_id?: string
          mode?: string
          score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "de_attempts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "de_items"
            referencedColumns: ["id"]
          },
        ]
      }
      de_flags: {
        Row: {
          created_at: string
          id: string
          item_id: string
          note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          note?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          note?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "de_flags_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "de_items"
            referencedColumns: ["id"]
          },
        ]
      }
      de_items: {
        Row: {
          article: string | null
          created_at: string
          english: string | null
          german: string
          id: string
          is_sample: boolean
          kind: string
          plural: string | null
          position: number
          subtopic_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          article?: string | null
          created_at?: string
          english?: string | null
          german: string
          id?: string
          is_sample?: boolean
          kind?: string
          plural?: string | null
          position?: number
          subtopic_id: string
          user_id?: string | null
        }
        Update: {
          article?: string | null
          created_at?: string
          english?: string | null
          german?: string
          id?: string
          is_sample?: boolean
          kind?: string
          plural?: string | null
          position?: number
          subtopic_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "de_items_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "de_subtopics"
            referencedColumns: ["id"]
          },
        ]
      }
      de_subjects: {
        Row: {
          color: string
          created_at: string
          id: string
          is_sample: boolean
          mode: string
          name: string
          position: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          is_sample?: boolean
          mode?: string
          name: string
          position?: number
          user_id?: string | null
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_sample?: boolean
          mode?: string
          name?: string
          position?: number
          user_id?: string | null
        }
        Relationships: []
      }
      de_subtopics: {
        Row: {
          created_at: string
          id: string
          is_sample: boolean
          name: string
          position: number
          subject_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_sample?: boolean
          name: string
          position?: number
          subject_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_sample?: boolean
          name?: string
          position?: number
          subject_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "de_subtopics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "de_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      deck_ratings: {
        Row: {
          created_at: string
          deck_id: string
          id: string
          note: string | null
          space_id: string | null
          stars: number
          under_review: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deck_id: string
          id?: string
          note?: string | null
          space_id?: string | null
          stars: number
          under_review?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deck_id?: string
          id?: string
          note?: string | null
          space_id?: string | null
          stars?: number
          under_review?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deck_ratings_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "shared_decks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deck_ratings_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      device_security_settings: {
        Row: {
          created_at: string
          default_device_limit: number
          id: boolean
          support_url: string
          telegram_url: string
          unlock_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_device_limit?: number
          id?: boolean
          support_url?: string
          telegram_url?: string
          unlock_code: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_device_limit?: number
          id?: boolean
          support_url?: string
          telegram_url?: string
          unlock_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_unlock_attempts: {
        Row: {
          code_used: string | null
          created_at: string
          id: string
          ip: string | null
          success: boolean
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_used?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          success?: boolean
          user_agent?: string | null
          user_id: string
        }
        Update: {
          code_used?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          success?: boolean
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      emith_board_charges: {
        Row: {
          amount: number
          created_at: string
          ref: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          ref: string
          session_id: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          ref?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      emith_bought_usage: {
        Row: {
          updated_at: string
          used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          updated_at?: string
          used?: number
          user_id: string
        }
        Update: {
          updated_at?: string
          used?: number
          user_id?: string
        }
        Relationships: []
      }
      emith_pack_purchases: {
        Row: {
          created_at: string
          environment: string
          id: string
          pack_slug: string
          quantity: number
          requests: number
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment: string
          id?: string
          pack_slug: string
          quantity?: number
          requests: number
          transaction_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          pack_slug?: string
          quantity?: number
          requests?: number
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      emith_packs: {
        Row: {
          active: boolean
          currency: string
          max_quantity: number
          name: string
          paddle_price_once: string | null
          price_cents: number
          requests: number
          slug: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          currency?: string
          max_quantity?: number
          name: string
          paddle_price_once?: string | null
          price_cents: number
          requests: number
          slug: string
          sort?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          currency?: string
          max_quantity?: number
          name?: string
          paddle_price_once?: string | null
          price_cents?: number
          requests?: number
          slug?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      flash_cards: {
        Row: {
          back: string
          created_at: string
          ease: number
          front: string
          id: string
          last_reviewed_at: string | null
          reviews: number
          sort: number
          subject_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back: string
          created_at?: string
          ease?: number
          front: string
          id?: string
          last_reviewed_at?: string | null
          reviews?: number
          sort?: number
          subject_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          back?: string
          created_at?: string
          ease?: number
          front?: string
          id?: string
          last_reviewed_at?: string | null
          reviews?: number
          sort?: number
          subject_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_cards_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "flash_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_subjects: {
        Row: {
          color: string
          created_at: string
          emoji: string | null
          id: string
          language: string | null
          name: string
          parent_id: string | null
          sort: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          emoji?: string | null
          id?: string
          language?: string | null
          name: string
          parent_id?: string | null
          sort?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          emoji?: string | null
          id?: string
          language?: string | null
          name?: string
          parent_id?: string | null
          sort?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_subjects_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "flash_subjects_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "flash_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      free_talk_config: {
        Row: {
          enabled: boolean
          id: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: boolean
        }
        Update: {
          enabled?: boolean
          id?: boolean
        }
        Relationships: []
      }
      free_talk_sessions: {
        Row: {
          active_at: string | null
          charged_seconds: number | null
          closed_at: string | null
          created_at: string
          deadline: string
          id: string
          period_key: string
          provider_call_id: string | null
          reserved_seconds: number
          room_name: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_at?: string | null
          charged_seconds?: number | null
          closed_at?: string | null
          created_at?: string
          deadline: string
          id: string
          period_key: string
          provider_call_id?: string | null
          reserved_seconds: number
          room_name: string
          state?: string
          user_id: string
        }
        Update: {
          active_at?: string | null
          charged_seconds?: number | null
          closed_at?: string | null
          created_at?: string
          deadline?: string
          id?: string
          period_key?: string
          provider_call_id?: string | null
          reserved_seconds?: number
          room_name?: string
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_talk_sessions_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      german_attempts: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          is_correct: boolean
          item_id: string
          mode: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          is_correct: boolean
          item_id: string
          mode: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          is_correct?: boolean
          item_id?: string
          mode?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_attempts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "german_items"
            referencedColumns: ["id"]
          },
        ]
      }
      german_courses: {
        Row: {
          content_type: string
          created_at: string
          id: string
          image_path: string | null
          position: number
          published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string
          created_at?: string
          id?: string
          image_path?: string | null
          position?: number
          published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          content_type?: string
          created_at?: string
          id?: string
          image_path?: string | null
          position?: number
          published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      german_flags: {
        Row: {
          course_id: string | null
          created_at: string
          english: string
          entry_id: string
          german: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string
          english: string
          entry_id: string
          german: string
          id?: string
          kind: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          english?: string
          entry_id?: string
          german?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_flags_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "german_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      german_items: {
        Row: {
          created_at: string
          id: string
          is_free: boolean
          kind: string
          position: number
          subject_id: string
          title: string
          video_storage_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_free?: boolean
          kind: string
          position?: number
          subject_id: string
          title: string
          video_storage_path?: string | null
          video_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_free?: boolean
          kind?: string
          position?: number
          subject_id?: string
          title?: string
          video_storage_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "german_items_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "german_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      german_quiz_options: {
        Row: {
          body: string
          id: string
          is_correct: boolean
          position: number
          question_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          is_correct?: boolean
          position?: number
          question_id: string
        }
        Update: {
          body?: string
          id?: string
          is_correct?: boolean
          position?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_quiz_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "german_quiz_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      german_quiz_questions: {
        Row: {
          created_at: string
          explanation: string | null
          id: string
          position: number
          prompt: string
          published: boolean
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string | null
          id?: string
          position?: number
          prompt: string
          published?: boolean
          quiz_id: string
        }
        Update: {
          created_at?: string
          explanation?: string | null
          id?: string
          position?: number
          prompt?: string
          published?: boolean
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "german_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      german_quizzes: {
        Row: {
          id: string
          item_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          item_id: string
        }
        Update: {
          id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_quizzes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "german_items"
            referencedColumns: ["id"]
          },
        ]
      }
      german_sentence_entries: {
        Row: {
          created_at: string
          english: string
          german: string
          id: string
          item_id: string
          notes: string | null
          position: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          english: string
          german: string
          id?: string
          item_id: string
          notes?: string | null
          position?: number
        }
        Update: {
          created_at?: string
          english?: string
          german?: string
          id?: string
          item_id?: string
          notes?: string | null
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "german_sentence_entries_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "german_items"
            referencedColumns: ["id"]
          },
        ]
      }
      german_shadowing_sessions: {
        Row: {
          course_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          kind: string
          score_avg: number
          subject_ids: string[]
          total_items: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind: string
          score_avg?: number
          subject_ids?: string[]
          total_items?: number
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind?: string
          score_avg?: number
          subject_ids?: string[]
          total_items?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_shadowing_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "german_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      german_subjects: {
        Row: {
          content_type: string
          course_id: string
          created_at: string
          id: string
          owner_user_id: string | null
          parent_id: string | null
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string
          course_id: string
          created_at?: string
          id?: string
          owner_user_id?: string | null
          parent_id?: string | null
          position?: number
          title: string
        }
        Update: {
          content_type?: string
          course_id?: string
          created_at?: string
          id?: string
          owner_user_id?: string | null
          parent_id?: string | null
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_subjects_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "german_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "german_subjects_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "german_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      german_voice_attempts: {
        Row: {
          created_at: string
          entry_id: string | null
          id: string
          item_id: string | null
          mode: string
          score: number | null
          subject_id: string | null
          target_text: string
          transcript: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id?: string | null
          id?: string
          item_id?: string | null
          mode?: string
          score?: number | null
          subject_id?: string | null
          target_text: string
          transcript?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string | null
          id?: string
          item_id?: string | null
          mode?: string
          score?: number | null
          subject_id?: string | null
          target_text?: string
          transcript?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "german_voice_attempts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "german_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "german_voice_attempts_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "german_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      german_word_entries: {
        Row: {
          created_at: string
          english: string
          example: string | null
          german: string
          id: string
          item_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          english: string
          example?: string | null
          german: string
          id?: string
          item_id: string
          position?: number
        }
        Update: {
          created_at?: string
          english?: string
          example?: string | null
          german?: string
          id?: string
          item_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "german_word_entries_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "german_items"
            referencedColumns: ["id"]
          },
        ]
      }
      groq_request_log: {
        Row: {
          at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          user_id: string
        }
        Update: {
          at?: string
          user_id?: string
        }
        Relationships: []
      }
      groq_request_usage: {
        Row: {
          period: string
          updated_at: string
          used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          period: string
          updated_at?: string
          used?: number
          user_id: string
        }
        Update: {
          period?: string
          updated_at?: string
          used?: number
          user_id?: string
        }
        Relationships: []
      }
      learning_languages: {
        Row: {
          code: string
          created_at: string
          direction: string
          enabled: boolean
          flag_country: string | null
          name_ar: string
          name_en: string
          name_native: string
          sort: number
          speech_code: string
          updated_at: string
          voice_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          direction?: string
          enabled?: boolean
          flag_country?: string | null
          name_ar: string
          name_en: string
          name_native: string
          sort?: number
          speech_code: string
          updated_at?: string
          voice_enabled?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          direction?: string
          enabled?: boolean
          flag_country?: string | null
          name_ar?: string
          name_en?: string
          name_native?: string
          sort?: number
          speech_code?: string
          updated_at?: string
          voice_enabled?: boolean
        }
        Relationships: []
      }
      lq_attempts: {
        Row: {
          answered_at: string
          correct: boolean
          flagged: boolean
          id: string
          lecture_id: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          correct?: boolean
          flagged?: boolean
          id?: string
          lecture_id: string
          question_id: string
          user_id: string
        }
        Update: {
          answered_at?: string
          correct?: boolean
          flagged?: boolean
          id?: string
          lecture_id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lq_attempts_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lq_lectures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lq_attempts_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "lq_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      lq_lectures: {
        Row: {
          best_score: number | null
          created_at: string
          difficulty: string
          id: string
          is_example: boolean
          key_points: NonNullable<Json>
          question_count: number
          source_name: string | null
          subtopic_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_score?: number | null
          created_at?: string
          difficulty?: string
          id?: string
          is_example?: boolean
          key_points?: NonNullable<Json>
          question_count?: number
          source_name?: string | null
          subtopic_id: string
          title: string
          user_id: string
        }
        Update: {
          best_score?: number | null
          created_at?: string
          difficulty?: string
          id?: string
          is_example?: boolean
          key_points?: NonNullable<Json>
          question_count?: number
          source_name?: string | null
          subtopic_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lq_lectures_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "lq_subtopics"
            referencedColumns: ["id"]
          },
        ]
      }
      lq_questions: {
        Row: {
          created_at: string
          explanation: string
          id: string
          lecture_id: string
          options: NonNullable<Json>
          point_ref: string | null
          sort_order: number
          stem: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string
          id?: string
          lecture_id: string
          options?: NonNullable<Json>
          point_ref?: string | null
          sort_order?: number
          stem: string
          user_id: string
        }
        Update: {
          created_at?: string
          explanation?: string
          id?: string
          lecture_id?: string
          options?: NonNullable<Json>
          point_ref?: string | null
          sort_order?: number
          stem?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lq_questions_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lq_lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      lq_subjects: {
        Row: {
          created_at: string
          id: string
          is_example: boolean
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_example?: boolean
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_example?: boolean
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      lq_subtopics: {
        Row: {
          created_at: string
          id: string
          is_example: boolean
          name: string
          sort_order: number
          subject_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_example?: boolean
          name: string
          sort_order?: number
          subject_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_example?: boolean
          name?: string
          sort_order?: number
          subject_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lq_subtopics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "lq_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      manual_plan_grants: {
        Row: {
          expires_at: string | null
          granted_at: string
          granted_by: string
          id: string
          overrides_paid: boolean
          plan_slug: string
          reason: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          starts_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          granted_at?: string
          granted_by: string
          id?: string
          overrides_paid?: boolean
          plan_slug: string
          reason?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          starts_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          granted_at?: string
          granted_by?: string
          id?: string
          overrides_paid?: boolean
          plan_slug?: string
          reason?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "manual_plan_grants_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_plan_grants_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "manual_plan_grants_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_plan_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          course_id: string
          created_at: string
          id: string
          question_id: string | null
          snippet_html: string
          snippet_text: string
          subject_id: string | null
          updated_at: string
          user_id: string
          user_note: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          question_id?: string | null
          snippet_html: string
          snippet_text?: string
          subject_id?: string | null
          updated_at?: string
          user_id: string
          user_note?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          question_id?: string | null
          snippet_html?: string
          snippet_text?: string
          subject_id?: string | null
          updated_at?: string
          user_id?: string
          user_note?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          id: boolean
          on_committee_resource: boolean
          on_event: boolean
          on_new_course: boolean
          on_urgent_announcement: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          on_committee_resource?: boolean
          on_event?: boolean
          on_new_course?: boolean
          on_urgent_announcement?: boolean
          updated_at?: string
        }
        Update: {
          id?: boolean
          on_committee_resource?: boolean
          on_event?: boolean
          on_new_course?: boolean
          on_urgent_announcement?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          amount_cents: number | null
          course_id: string | null
          created_at: string
          currency: string | null
          environment: string
          id: string
          paddle_event_id: string | null
          paddle_transaction_id: string | null
          raw: Json | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          course_id?: string | null
          created_at?: string
          currency?: string | null
          environment?: string
          id?: string
          paddle_event_id?: string | null
          paddle_transaction_id?: string | null
          raw?: Json | null
          status: string
          user_id?: string | null
        }
        Update: {
          amount_cents?: number | null
          course_id?: string | null
          created_at?: string
          currency?: string | null
          environment?: string
          id?: string
          paddle_event_id?: string | null
          paddle_transaction_id?: string | null
          raw?: Json | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      plan_credit_grants: {
        Row: {
          ai_questions: number
          all_in_one_lectures: number
          all_in_one_questions: number
          archive_questions: number
          calendar_items: number
          created_at: string
          environment: string
          expires_at: string | null
          flashcards: number
          groups: number
          id: string
          plan_slug: string
          rita_questions: number
          summaries: number
          todo_tasks: number
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_questions?: number
          all_in_one_lectures?: number
          all_in_one_questions?: number
          archive_questions?: number
          calendar_items?: number
          created_at?: string
          environment?: string
          expires_at?: string | null
          flashcards?: number
          groups?: number
          id?: string
          plan_slug: string
          rita_questions?: number
          summaries?: number
          todo_tasks?: number
          transaction_id: string
          user_id: string
        }
        Update: {
          ai_questions?: number
          all_in_one_lectures?: number
          all_in_one_questions?: number
          archive_questions?: number
          calendar_items?: number
          created_at?: string
          environment?: string
          expires_at?: string | null
          flashcards?: number
          groups?: number
          id?: string
          plan_slug?: string
          rita_questions?: number
          summaries?: number
          todo_tasks?: number
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          billing_kind: string
          billing_months: number
          compare_cents: number | null
          created_at: string
          cta_label: string
          currency: string
          feature_ai_import: boolean
          feature_all_in_one: boolean
          feature_archive_qgen: boolean
          feature_lecture_qgen: boolean
          feature_review: boolean
          free_talk_period: string
          free_talk_seconds: number
          highlight: boolean
          max_ai_questions: number | null
          max_all_in_one_lectures: number | null
          max_all_in_one_questions: number | null
          max_archive_questions: number | null
          max_calendar_items: number | null
          max_flashcards: number | null
          max_groq_requests: number | null
          max_groups: number | null
          max_summaries: number | null
          max_todo_tasks: number | null
          name: string
          offer_ends_at: string | null
          once_cents: number
          paddle_price_monthly: string | null
          paddle_price_once: string | null
          paddle_price_yearly: string | null
          perks: string[]
          price_cents: number
          published: boolean
          ribbon_color: string | null
          ribbon_label: string | null
          rich_cards: boolean
          rita_voice_minutes_monthly: number
          slug: string
          sort: number
          tagline: string
          todo_full: boolean
          updated_at: string
          yearly_cents: number
        }
        ComputedFields: never
        Insert: {
          billing_kind?: string
          billing_months?: number
          compare_cents?: number | null
          created_at?: string
          cta_label?: string
          currency?: string
          feature_ai_import?: boolean
          feature_all_in_one?: boolean
          feature_archive_qgen?: boolean
          feature_lecture_qgen?: boolean
          feature_review?: boolean
          free_talk_period?: string
          free_talk_seconds?: number
          highlight?: boolean
          max_ai_questions?: number | null
          max_all_in_one_lectures?: number | null
          max_all_in_one_questions?: number | null
          max_archive_questions?: number | null
          max_calendar_items?: number | null
          max_flashcards?: number | null
          max_groq_requests?: number | null
          max_groups?: number | null
          max_summaries?: number | null
          max_todo_tasks?: number | null
          name: string
          offer_ends_at?: string | null
          once_cents?: number
          paddle_price_monthly?: string | null
          paddle_price_once?: string | null
          paddle_price_yearly?: string | null
          perks?: string[]
          price_cents?: number
          published?: boolean
          ribbon_color?: string | null
          ribbon_label?: string | null
          rich_cards?: boolean
          rita_voice_minutes_monthly?: number
          slug: string
          sort?: number
          tagline?: string
          todo_full?: boolean
          updated_at?: string
          yearly_cents?: number
        }
        Update: {
          billing_kind?: string
          billing_months?: number
          compare_cents?: number | null
          created_at?: string
          cta_label?: string
          currency?: string
          feature_ai_import?: boolean
          feature_all_in_one?: boolean
          feature_archive_qgen?: boolean
          feature_lecture_qgen?: boolean
          feature_review?: boolean
          free_talk_period?: string
          free_talk_seconds?: number
          highlight?: boolean
          max_ai_questions?: number | null
          max_all_in_one_lectures?: number | null
          max_all_in_one_questions?: number | null
          max_archive_questions?: number | null
          max_calendar_items?: number | null
          max_flashcards?: number | null
          max_groq_requests?: number | null
          max_groups?: number | null
          max_summaries?: number | null
          max_todo_tasks?: number | null
          name?: string
          offer_ends_at?: string | null
          once_cents?: number
          paddle_price_monthly?: string | null
          paddle_price_once?: string | null
          paddle_price_yearly?: string | null
          perks?: string[]
          price_cents?: number
          published?: boolean
          ribbon_color?: string | null
          ribbon_label?: string | null
          rich_cards?: boolean
          rita_voice_minutes_monthly?: number
          slug?: string
          sort?: number
          tagline?: string
          todo_full?: boolean
          updated_at?: string
          yearly_cents?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          device_limit: number | null
          display_name: string | null
          email: string
          full_name: string
          id: string
          learning_language: string | null
          legacy_language: string | null
          lock_kind: string | null
          lock_message: string | null
          lock_reason: string | null
          lock_until: string | null
          locked_at: string | null
          phone: string | null
          tour_seen_at: string | null
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          device_limit?: number | null
          display_name?: string | null
          email: string
          full_name: string
          id: string
          learning_language?: string | null
          legacy_language?: string | null
          lock_kind?: string | null
          lock_message?: string | null
          lock_reason?: string | null
          lock_until?: string | null
          locked_at?: string | null
          phone?: string | null
          tour_seen_at?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          device_limit?: number | null
          display_name?: string | null
          email?: string
          full_name?: string
          id?: string
          learning_language?: string | null
          legacy_language?: string | null
          lock_kind?: string | null
          lock_message?: string | null
          lock_reason?: string | null
          lock_until?: string | null
          locked_at?: string | null
          phone?: string | null
          tour_seen_at?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_learning_language_fkey"
            columns: ["learning_language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "profiles_legacy_language_fkey"
            columns: ["legacy_language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      promo_code_redemptions: {
        Row: {
          billing: string
          code: string
          created_at: string
          expires_at: string
          id: string
          plan_slug: string
          redeemed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing?: string
          code: string
          created_at?: string
          expires_at: string
          id?: string
          plan_slug: string
          redeemed_at?: string
          user_id: string
        }
        Update: {
          billing?: string
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          plan_slug?: string
          redeemed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          full_name: string | null
          id: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "public_profiles_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_deliveries: {
        Row: {
          created_at: string
          endpoint: string
          error: string
          id: string
          message_id: string
          ok: boolean
          status_code: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint?: string
          error?: string
          id?: string
          message_id: string
          ok?: boolean
          status_code?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          endpoint?: string
          error?: string
          id?: string
          message_id?: string
          ok?: boolean
          status_code?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "push_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      push_messages: {
        Row: {
          audience_group_ids: string[]
          body_ar: string
          body_en: string
          created_at: string
          created_by: string | null
          failed_count: number
          id: string
          scheduled_at: string | null
          sent_at: string | null
          sent_count: number
          source: string
          status: string
          title_ar: string
          title_en: string
          url: string
        }
        ComputedFields: never
        Insert: {
          audience_group_ids?: string[]
          body_ar?: string
          body_en?: string
          created_at?: string
          created_by?: string | null
          failed_count?: number
          id?: string
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number
          source?: string
          status?: string
          title_ar?: string
          title_en?: string
          url?: string
        }
        Update: {
          audience_group_ids?: string[]
          body_ar?: string
          body_en?: string
          created_at?: string
          created_by?: string | null
          failed_count?: number
          id?: string
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number
          source?: string
          status?: string
          title_ar?: string
          title_en?: string
          url?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          enabled: boolean
          endpoint: string
          id: string
          lang: string
          last_used_at: string | null
          p256dh: string
          user_agent: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          enabled?: boolean
          endpoint: string
          id?: string
          lang?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          enabled?: boolean
          endpoint?: string
          id?: string
          lang?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string
          user_id?: string
        }
        Relationships: []
      }
      question_attempts: {
        Row: {
          attempted_at: string
          id: string
          is_correct: boolean
          mode: string
          question_id: string
          selected_label: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          id?: string
          is_correct?: boolean
          mode: string
          question_id: string
          selected_label?: string | null
          user_id: string
        }
        Update: {
          attempted_at?: string
          id?: string
          is_correct?: boolean
          mode?: string
          question_id?: string
          selected_label?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_attempts_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_flags: {
        Row: {
          created_at: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          question_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_flags_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_options: {
        Row: {
          created_at: string
          id: string
          is_correct: boolean
          label: string
          owner_user_id: string | null
          question_id: string
          sort_order: number
          text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_correct?: boolean
          label: string
          owner_user_id?: string | null
          question_id: string
          sort_order?: number
          text?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_correct?: boolean
          label?: string
          owner_user_id?: string | null
          question_id?: string
          sort_order?: number
          text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_set_ratings: {
        Row: {
          created_at: string
          id: string
          note: string | null
          set_id: string
          space_id: string | null
          stars: number
          under_review: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          set_id: string
          space_id?: string | null
          stars: number
          under_review?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          set_id?: string
          space_id?: string | null
          stars?: number
          under_review?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_set_ratings_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "shared_question_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_set_ratings_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          created_at: string
          explanation: string | null
          id: string
          image_url: string | null
          owner_user_id: string | null
          sort_order: number
          stem: string
          stem_hash: string | null
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string | null
          id?: string
          image_url?: string | null
          owner_user_id?: string | null
          sort_order?: number
          stem: string
          stem_hash?: never
          subject_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          explanation?: string | null
          id?: string
          image_url?: string | null
          owner_user_id?: string | null
          sort_order?: number
          stem?: string
          stem_hash?: never
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      review_events: {
        Row: {
          card_id: string
          created_at: string
          elapsed_days: number | null
          grade: number
          id: string
          language: string | null
          ms: number
          prev: Json | null
          sub_subject: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          elapsed_days?: number | null
          grade: number
          id?: string
          language?: string | null
          ms?: number
          prev?: Json | null
          sub_subject?: string
          subject?: string
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          elapsed_days?: number | null
          grade?: number
          id?: string
          language?: string | null
          ms?: number
          prev?: Json | null
          sub_subject?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_events_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      rita_ai_chunks: {
        Row: {
          batch_id: string | null
          chunk_index: number
          chunk_text: string | null
          created_at: string
          error: string | null
          id: string
          imported_count: number
          job_id: string
          page_from: number
          page_to: number
          question_blocks: Json | null
          results: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          chunk_index: number
          chunk_text?: string | null
          created_at?: string
          error?: string | null
          id?: string
          imported_count?: number
          job_id: string
          page_from: number
          page_to: number
          question_blocks?: Json | null
          results?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          batch_id?: string | null
          chunk_index?: number
          chunk_text?: string | null
          created_at?: string
          error?: string | null
          id?: string
          imported_count?: number
          job_id?: string
          page_from?: number
          page_to?: number
          question_blocks?: Json | null
          results?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_ai_chunks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "rita_ai_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_ai_jobs: {
        Row: {
          chunks_done: number
          chunks_total: number
          course_id: string
          created_at: string
          error: string | null
          group_id: string | null
          id: string
          imported_total: number
          lease_until: string | null
          log: NonNullable<Json>
          pages_per_chunk: number
          pdf_name: string
          status: string
          subject_id: string
          total_pages: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chunks_done?: number
          chunks_total?: number
          course_id: string
          created_at?: string
          error?: string | null
          group_id?: string | null
          id?: string
          imported_total?: number
          lease_until?: string | null
          log?: NonNullable<Json>
          pages_per_chunk?: number
          pdf_name: string
          status?: string
          subject_id: string
          total_pages?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          chunks_done?: number
          chunks_total?: number
          course_id?: string
          created_at?: string
          error?: string | null
          group_id?: string | null
          id?: string
          imported_total?: number
          lease_until?: string | null
          log?: NonNullable<Json>
          pages_per_chunk?: number
          pdf_name?: string
          status?: string
          subject_id?: string
          total_pages?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rita_conversation_reviews: {
        Row: {
          conversation_id: string
          data: Json | null
          error: string | null
          model: string | null
          reviewed_at: string
          rubric_version: number
          stats: Json | null
          status: string
          turns_reviewed: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          data?: Json | null
          error?: string | null
          model?: string | null
          reviewed_at?: string
          rubric_version: number
          stats?: Json | null
          status?: string
          turns_reviewed: number
          user_id: string
        }
        Update: {
          conversation_id?: string
          data?: Json | null
          error?: string | null
          model?: string | null
          reviewed_at?: string
          rubric_version?: number
          stats?: Json | null
          status?: string
          turns_reviewed?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_conversation_reviews_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_curricula: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          image_url: string | null
          kind: string
          level: string
          page_count: number
          page_offset: number
          pdf_path: string | null
          read_cursor: number
          status: string
          target_language: string
          taught_cursor: number
          title: string
          title_ar: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          kind: string
          level?: string
          page_count?: number
          page_offset?: number
          pdf_path?: string | null
          read_cursor?: number
          status?: string
          target_language?: string
          taught_cursor?: number
          title: string
          title_ar?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          level?: string
          page_count?: number
          page_offset?: number
          pdf_path?: string | null
          read_cursor?: number
          status?: string
          target_language?: string
          taught_cursor?: number
          title?: string
          title_ar?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_curricula_target_language_fkey"
            columns: ["target_language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      rita_curriculum_pages: {
        Row: {
          blank_confirmed: boolean
          created_at: string
          curriculum_id: string
          has_text_layer: boolean
          page_no: number
          text: string
          transcribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          blank_confirmed?: boolean
          created_at?: string
          curriculum_id: string
          has_text_layer?: boolean
          page_no: number
          text?: string
          transcribed_at?: string | null
        }
        Update: {
          blank_confirmed?: boolean
          created_at?: string
          curriculum_id?: string
          has_text_layer?: boolean
          page_no?: number
          text?: string
          transcribed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_curriculum_pages_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "rita_curricula"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_curriculum_windows: {
        Row: {
          created_at: string
          created_by: string | null
          curriculum_id: string
          from_page: number
          id: string
          model: string | null
          source: string
          summary: NonNullable<Json>
          to_page: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          curriculum_id: string
          from_page: number
          id?: string
          model?: string | null
          source?: string
          summary: NonNullable<Json>
          to_page: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          curriculum_id?: string
          from_page?: number
          id?: string
          model?: string | null
          source?: string
          summary?: NonNullable<Json>
          to_page?: number
        }
        Relationships: [
          {
            foreignKeyName: "rita_curriculum_windows_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "rita_curricula"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_feature_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      rita_film_clips: {
        Row: {
          ar: string
          context_ar: string
          created_at: string
          created_by: string | null
          credit: string
          credit_url: string
          en: string
          end_s: number | null
          gif_id: string | null
          gif_mp4: string | null
          gif_page: string | null
          gif_still: string | null
          id: string
          kind: string
          legacy_id: number | null
          poster_path: string | null
          poster_url: string | null
          source: string
          start_s: number | null
          target: string
          target_ar: string
          updated_at: string
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          ar?: string
          context_ar?: string
          created_at?: string
          created_by?: string | null
          credit?: string
          credit_url?: string
          en: string
          end_s?: number | null
          gif_id?: string | null
          gif_mp4?: string | null
          gif_page?: string | null
          gif_still?: string | null
          id?: string
          kind?: string
          legacy_id?: number | null
          poster_path?: string | null
          poster_url?: string | null
          source?: string
          start_s?: number | null
          target?: string
          target_ar?: string
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          ar?: string
          context_ar?: string
          created_at?: string
          created_by?: string | null
          credit?: string
          credit_url?: string
          en?: string
          end_s?: number | null
          gif_id?: string | null
          gif_mp4?: string | null
          gif_page?: string | null
          gif_still?: string | null
          id?: string
          kind?: string
          legacy_id?: number | null
          poster_path?: string | null
          poster_url?: string | null
          source?: string
          start_s?: number | null
          target?: string
          target_ar?: string
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      rita_free_conversation_messages: {
        Row: {
          client_message_id: string
          content: string
          conversation_id: string
          created_at: string
          delivery_status: string
          generated_content: string | null
          grammar: string | null
          id: number
          role: string
          session_id: string | null
          source: string
          spoken_content: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_message_id: string
          content: string
          conversation_id: string
          created_at?: string
          delivery_status?: string
          generated_content?: string | null
          grammar?: string | null
          id?: number
          role: string
          session_id?: string | null
          source?: string
          spoken_content?: string | null
          user_id: string
        }
        Update: {
          client_message_id?: string
          content?: string
          conversation_id?: string
          created_at?: string
          delivery_status?: string
          generated_content?: string | null
          grammar?: string | null
          id?: number
          role?: string
          session_id?: string | null
          source?: string
          spoken_content?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_free_conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_free_conversation_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_free_conversations: {
        Row: {
          archived_at: string | null
          created_at: string
          dialect_preference: string
          id: string
          language_preference: string
          last_message_at: string | null
          learning_language: string | null
          message_count: number
          pinned_at: string | null
          title: string
          title_is_custom: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          dialect_preference?: string
          id?: string
          language_preference?: string
          last_message_at?: string | null
          learning_language?: string | null
          message_count?: number
          pinned_at?: string | null
          title?: string
          title_is_custom?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          dialect_preference?: string
          id?: string
          language_preference?: string
          last_message_at?: string | null
          learning_language?: string | null
          message_count?: number
          pinned_at?: string | null
          title?: string
          title_is_custom?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_free_conversations_learning_language_fkey"
            columns: ["learning_language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      rita_image_generations: {
        Row: {
          bytes: number | null
          created_at: string
          error: string | null
          id: string
          prompt_preview: string
          quality: string
          size: string
          status: string
          storage_path: string | null
          style: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          created_at?: string
          error?: string | null
          id?: string
          prompt_preview?: string
          quality: string
          size: string
          status?: string
          storage_path?: string | null
          style: string
        }
        Update: {
          bytes?: number | null
          created_at?: string
          error?: string | null
          id?: string
          prompt_preview?: string
          quality?: string
          size?: string
          status?: string
          storage_path?: string | null
          style?: string
        }
        Relationships: []
      }
      rita_issue_reports: {
        Row: {
          build: string | null
          category: string
          conversation_id: string | null
          created_at: string
          id: string
          ledger: NonNullable<Json>
          note: string | null
          reply_message_id: string | null
          session_id: string | null
          turn_ref: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          build?: string | null
          category: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          ledger?: NonNullable<Json>
          note?: string | null
          reply_message_id?: string | null
          session_id?: string | null
          turn_ref?: string | null
          user_id: string
        }
        Update: {
          build?: string | null
          category?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          ledger?: NonNullable<Json>
          note?: string | null
          reply_message_id?: string | null
          session_id?: string | null
          turn_ref?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_issue_reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_issue_reports_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_issues: {
        Row: {
          category: string | null
          cause: string | null
          created_at: string
          description: string
          fix_baseline_build: string | null
          fix_marked_at: string | null
          fix_where: string
          id: string
          merged_into: string | null
          note: string | null
          pr_url: string | null
          status: string
          suggested_merge_into: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cause?: string | null
          created_at?: string
          description?: string
          fix_baseline_build?: string | null
          fix_marked_at?: string | null
          fix_where?: string
          id?: string
          merged_into?: string | null
          note?: string | null
          pr_url?: string | null
          status?: string
          suggested_merge_into?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          cause?: string | null
          created_at?: string
          description?: string
          fix_baseline_build?: string | null
          fix_marked_at?: string | null
          fix_where?: string
          id?: string
          merged_into?: string | null
          note?: string | null
          pr_url?: string | null
          status?: string
          suggested_merge_into?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_issues_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "rita_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_issues_suggested_merge_into_fkey"
            columns: ["suggested_merge_into"]
            isOneToOne: false
            referencedRelation: "rita_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_contents: {
        Row: {
          content: NonNullable<Json>
          content_schema: number
          lesson_id: string
          status: string
          updated_at: string
          version: number
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          content_schema?: number
          lesson_id: string
          status?: string
          updated_at?: string
          version?: number
          warnings?: NonNullable<Json>
        }
        Update: {
          content?: NonNullable<Json>
          content_schema?: number
          lesson_id?: string
          status?: string
          updated_at?: string
          version?: number
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_contents_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_guides: {
        Row: {
          allow_download: boolean
          content: Json | null
          created_at: string
          created_by: string | null
          curriculum_id: string
          error_code: string | null
          error_message: string | null
          from_page: number
          id: string
          learner_path: string | null
          lesson_id: string | null
          model: string | null
          status: string
          storage_path: string | null
          title: string
          to_page: number
          updated_at: string
          version: number
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          allow_download?: boolean
          content?: Json | null
          created_at?: string
          created_by?: string | null
          curriculum_id: string
          error_code?: string | null
          error_message?: string | null
          from_page: number
          id?: string
          learner_path?: string | null
          lesson_id?: string | null
          model?: string | null
          status?: string
          storage_path?: string | null
          title: string
          to_page: number
          updated_at?: string
          version?: number
          warnings?: NonNullable<Json>
        }
        Update: {
          allow_download?: boolean
          content?: Json | null
          created_at?: string
          created_by?: string | null
          curriculum_id?: string
          error_code?: string | null
          error_message?: string | null
          from_page?: number
          id?: string
          learner_path?: string | null
          lesson_id?: string | null
          model?: string | null
          status?: string
          storage_path?: string | null
          title?: string
          to_page?: number
          updated_at?: string
          version?: number
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_guides_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "rita_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_lesson_guides_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_item_results: {
        Row: {
          channel: string
          created_at: string
          given: string
          hint_used: boolean
          id: string
          independent: boolean
          item_id: string
          phase: string
          revision: number
          run_id: string
          skill_tag: string
          status: string
          stt_suspect: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          given?: string
          hint_used?: boolean
          id?: string
          independent?: boolean
          item_id: string
          phase: string
          revision: number
          run_id: string
          skill_tag?: string
          status: string
          stt_suspect?: boolean
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          given?: string
          hint_used?: boolean
          id?: string
          independent?: boolean
          item_id?: string
          phase?: string
          revision?: number
          run_id?: string
          skill_tag?: string
          status?: string
          stt_suspect?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_item_results_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "rita_lesson_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_progress: {
        Row: {
          attempts: number
          best_score: number
          completed_at: string | null
          evaluations: number
          id: string
          last_completed_at: string | null
          lesson_id: string
          lesson_version: number
          objectives: NonNullable<Json>
          rita_session_id: string | null
          score: number
          stars: number
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          best_score?: number
          completed_at?: string | null
          evaluations?: number
          id?: string
          last_completed_at?: string | null
          lesson_id: string
          lesson_version?: number
          objectives?: NonNullable<Json>
          rita_session_id?: string | null
          score?: number
          stars?: number
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          best_score?: number
          completed_at?: string | null
          evaluations?: number
          id?: string
          last_completed_at?: string | null
          lesson_id?: string
          lesson_version?: number
          objectives?: NonNullable<Json>
          rita_session_id?: string | null
          score?: number
          stars?: number
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_resources: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          kind: string
          lesson_id: string
          note: string
          position: number
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind: string
          lesson_id: string
          note?: string
          position?: number
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          kind?: string
          lesson_id?: string
          note?: string
          position?: number
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_resources_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_runs: {
        Row: {
          completed_at: string | null
          content: NonNullable<Json>
          content_version: number
          id: string
          lesson_id: string | null
          preview: boolean
          revision: number
          sample: string | null
          started_at: string
          state: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          content: NonNullable<Json>
          content_version?: number
          id?: string
          lesson_id?: string | null
          preview?: boolean
          revision?: number
          sample?: string | null
          started_at?: string
          state: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          content?: NonNullable<Json>
          content_version?: number
          id?: string
          lesson_id?: string | null
          preview?: boolean
          revision?: number
          sample?: string | null
          started_at?: string
          state?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_runs_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lesson_slides: {
        Row: {
          created_at: string
          created_by: string | null
          lesson_id: string
          model: string | null
          shared: boolean
          slides: NonNullable<Json>
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          lesson_id: string
          model?: string | null
          shared?: boolean
          slides?: NonNullable<Json>
          source?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          lesson_id?: string
          model?: string | null
          shared?: boolean
          slides?: NonNullable<Json>
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_lesson_slides_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_lessons: {
        Row: {
          created_at: string
          created_by: string | null
          curriculum_id: string
          experience: string
          id: string
          image_generating_at: string | null
          image_prompt: string | null
          image_url: string | null
          lesson_no: number
          model: string | null
          objectives: NonNullable<Json>
          path_order: number | null
          plan: NonNullable<Json>
          published_at: string | null
          source: string
          source_from_page: number
          source_to_page: number
          status: string
          study_guide_id: string | null
          title: string
          title_ar: string
          topic: string
          updated_at: string
          version: number
          vocabulary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          curriculum_id: string
          experience?: string
          id?: string
          image_generating_at?: string | null
          image_prompt?: string | null
          image_url?: string | null
          lesson_no: number
          model?: string | null
          objectives?: NonNullable<Json>
          path_order?: number | null
          plan?: NonNullable<Json>
          published_at?: string | null
          source?: string
          source_from_page: number
          source_to_page: number
          status?: string
          study_guide_id?: string | null
          title: string
          title_ar?: string
          topic?: string
          updated_at?: string
          version?: number
          vocabulary?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          curriculum_id?: string
          experience?: string
          id?: string
          image_generating_at?: string | null
          image_prompt?: string | null
          image_url?: string | null
          lesson_no?: number
          model?: string | null
          objectives?: NonNullable<Json>
          path_order?: number | null
          plan?: NonNullable<Json>
          published_at?: string | null
          source?: string
          source_from_page?: number
          source_to_page?: number
          status?: string
          study_guide_id?: string | null
          title?: string
          title_ar?: string
          topic?: string
          updated_at?: string
          version?: number
          vocabulary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rita_lessons_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "rita_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_lessons_study_guide_id_fkey"
            columns: ["study_guide_id"]
            isOneToOne: false
            referencedRelation: "rita_lesson_guides"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_path_item_resources: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          item_id: string
          kind: string
          position: number
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          item_id: string
          kind: string
          position?: number
          title: string
          url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          item_id?: string
          kind?: string
          position?: number
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_path_item_resources_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "rita_path_items"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_path_items: {
        Row: {
          clip_exercises: string[] | null
          clip_ids: string[]
          created_at: string
          created_by: string | null
          exercise_mode: string | null
          film_lines: number[]
          gif_lines: number[]
          id: string
          kind: string
          language: string
          map_level: string | null
          path_order: number
          quiz_count: number
          title: string
          updated_at: string
          word_count: number
        }
        ComputedFields: never
        Insert: {
          clip_exercises?: string[] | null
          clip_ids?: string[]
          created_at?: string
          created_by?: string | null
          exercise_mode?: string | null
          film_lines?: number[]
          gif_lines?: number[]
          id?: string
          kind: string
          language?: string
          map_level?: string | null
          path_order: number
          quiz_count?: number
          title: string
          updated_at?: string
          word_count?: number
        }
        Update: {
          clip_exercises?: string[] | null
          clip_ids?: string[]
          created_at?: string
          created_by?: string | null
          exercise_mode?: string | null
          film_lines?: number[]
          gif_lines?: number[]
          id?: string
          kind?: string
          language?: string
          map_level?: string | null
          path_order?: number
          quiz_count?: number
          title?: string
          updated_at?: string
          word_count?: number
        }
        Relationships: []
      }
      rita_path_quizzes: {
        Row: {
          item_id: string
          questions: NonNullable<Json>
          version: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          questions: NonNullable<Json>
          version?: string
        }
        Update: {
          item_id?: string
          questions?: NonNullable<Json>
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_path_quizzes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "rita_path_items"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_path_words: {
        Row: {
          exercises: string[]
          item_id: string
          sentences: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          version: string
          words: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          exercises?: string[]
          item_id: string
          sentences?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: string
          words?: NonNullable<Json>
        }
        Update: {
          exercises?: string[]
          item_id?: string
          sentences?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: string
          words?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rita_path_words_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "rita_path_items"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_replay_runs: {
        Row: {
          cases: NonNullable<Json>
          error: string | null
          failed: number
          finished_at: string | null
          flaky: number
          id: string
          issue_id: string
          passed: number
          prompt_changed: boolean | null
          started_at: string
          status: string
          total: number
          trigger: string
          worker_build: string | null
        }
        ComputedFields: never
        Insert: {
          cases?: NonNullable<Json>
          error?: string | null
          failed?: number
          finished_at?: string | null
          flaky?: number
          id?: string
          issue_id: string
          passed?: number
          prompt_changed?: boolean | null
          started_at?: string
          status?: string
          total?: number
          trigger: string
          worker_build?: string | null
        }
        Update: {
          cases?: NonNullable<Json>
          error?: string | null
          failed?: number
          finished_at?: string | null
          flaky?: number
          id?: string
          issue_id?: string
          passed?: number
          prompt_changed?: boolean | null
          started_at?: string
          status?: string
          total?: number
          trigger?: string
          worker_build?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_replay_runs_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "rita_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_review_feedback: {
        Row: {
          agree: boolean
          created_at: string
          note: string | null
          review_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agree: boolean
          created_at?: string
          note?: string | null
          review_id: string
          user_id: string
        }
        Update: {
          agree?: boolean
          created_at?: string
          note?: string | null
          review_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_review_feedback_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: true
            referencedRelation: "rita_turn_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_review_runs: {
        Row: {
          conversation_id: string
          lock_until: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          lock_until?: string | null
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          lock_until?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_review_runs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_review_settings: {
        Row: {
          assign_lock_until: string | null
          daily_turn_limit: number
          enabled: boolean
          id: boolean
          last_merge_pass_at: string | null
          last_replay_build: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assign_lock_until?: string | null
          daily_turn_limit?: number
          enabled?: boolean
          id?: boolean
          last_merge_pass_at?: string | null
          last_replay_build?: string | null
          updated_at?: string
        }
        Update: {
          assign_lock_until?: string | null
          daily_turn_limit?: number
          enabled?: boolean
          id?: boolean
          last_merge_pass_at?: string | null
          last_replay_build?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rita_reviewer_checks: {
        Row: {
          error: string | null
          failed: number
          finished_at: string | null
          id: string
          model: string | null
          passed: number
          results: NonNullable<Json>
          rubric_version: number
          started_at: string
          status: string
          total: number
          trigger: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          model?: string | null
          passed?: number
          results?: NonNullable<Json>
          rubric_version: number
          started_at?: string
          status?: string
          total?: number
          trigger?: string
        }
        Update: {
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          model?: string | null
          passed?: number
          results?: NonNullable<Json>
          rubric_version?: number
          started_at?: string
          status?: string
          total?: number
          trigger?: string
        }
        Relationships: []
      }
      rita_study_actions: {
        Row: {
          action: string
          block_ids: string[]
          channel: string | null
          created_at: string
          guide_id: string | null
          lesson_id: string
          note: string | null
          quota_group: string
          request_id: string
          selection_len: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          block_ids?: string[]
          channel?: string | null
          created_at?: string
          guide_id?: string | null
          lesson_id: string
          note?: string | null
          quota_group: string
          request_id: string
          selection_len?: number
          user_id: string
        }
        Update: {
          action?: string
          block_ids?: string[]
          channel?: string | null
          created_at?: string
          guide_id?: string | null
          lesson_id?: string
          note?: string | null
          quota_group?: string
          request_id?: string
          selection_len?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_study_actions_guide_id_fkey"
            columns: ["guide_id"]
            isOneToOne: false
            referencedRelation: "rita_lesson_guides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_study_actions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "rita_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_turn_metrics: {
        Row: {
          browser: string | null
          client_turn_id: string | null
          created_at: string
          deepgram_detail: string | null
          deepgram_event: string | null
          deepgram_result_ms: number | null
          deepgram_speech_ms: number | null
          diagnostic_code: string | null
          end_reason: string | null
          error_stage: string | null
          fallback_used: boolean
          filler_used: boolean
          first_audio_ms: number | null
          first_audio_sent_ms: number | null
          first_interim_ms: number | null
          first_token_ms: number | null
          first_token_to_tts_ms: number | null
          id: string
          interrupted: boolean
          language: string | null
          last_stage: string | null
          network_type: string | null
          pipeline_mode: string
          planned_audio_ms: number
          playback_end_ms: number | null
          played_audio_ms: number
          received_audio_ms: number
          reconnect_count: number
          reply_char_count: number
          request_sent_ms: number | null
          response_model: string | null
          response_provider: string | null
          second_pass_ms: number | null
          second_pass_used: boolean
          segments_completed: number
          segments_planned: number
          segments_played: number
          segments_received: number
          segments_requested: number
          server_allowance_ms: number | null
          server_auth_ms: number | null
          server_config_ms: number | null
          server_first_token_ms: number | null
          server_reply_done_ms: number | null
          session_id: string | null
          signal_start_ms: number | null
          speech_end_ms: number | null
          speech_end_to_first_audio_ms: number | null
          speech_end_to_transcript_ms: number | null
          speech_start_ms: number | null
          status: string
          text_complete_ms: number | null
          text_rendered_ms: number | null
          trace_id: string | null
          transcript_char_count: number
          transcript_final_ms: number | null
          transcript_to_first_token_ms: number | null
          transcription_end_reason: string | null
          turn_id: string | null
          updated_at: string
          user_id: string
          voice_engine: string | null
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          client_turn_id?: string | null
          created_at?: string
          deepgram_detail?: string | null
          deepgram_event?: string | null
          deepgram_result_ms?: number | null
          deepgram_speech_ms?: number | null
          diagnostic_code?: string | null
          end_reason?: string | null
          error_stage?: string | null
          fallback_used?: boolean
          filler_used?: boolean
          first_audio_ms?: number | null
          first_audio_sent_ms?: number | null
          first_interim_ms?: number | null
          first_token_ms?: number | null
          first_token_to_tts_ms?: number | null
          id?: string
          interrupted?: boolean
          language?: string | null
          last_stage?: string | null
          network_type?: string | null
          pipeline_mode: string
          planned_audio_ms?: number
          playback_end_ms?: number | null
          played_audio_ms?: number
          received_audio_ms?: number
          reconnect_count?: number
          reply_char_count?: number
          request_sent_ms?: number | null
          response_model?: string | null
          response_provider?: string | null
          second_pass_ms?: number | null
          second_pass_used?: boolean
          segments_completed?: number
          segments_planned?: number
          segments_played?: number
          segments_received?: number
          segments_requested?: number
          server_allowance_ms?: number | null
          server_auth_ms?: number | null
          server_config_ms?: number | null
          server_first_token_ms?: number | null
          server_reply_done_ms?: number | null
          session_id?: string | null
          signal_start_ms?: number | null
          speech_end_ms?: number | null
          speech_end_to_first_audio_ms?: number | null
          speech_end_to_transcript_ms?: number | null
          speech_start_ms?: number | null
          status?: string
          text_complete_ms?: number | null
          text_rendered_ms?: number | null
          trace_id?: string | null
          transcript_char_count?: number
          transcript_final_ms?: number | null
          transcript_to_first_token_ms?: number | null
          transcription_end_reason?: string | null
          turn_id?: string | null
          updated_at?: string
          user_id: string
          voice_engine?: string | null
        }
        Update: {
          browser?: string | null
          client_turn_id?: string | null
          created_at?: string
          deepgram_detail?: string | null
          deepgram_event?: string | null
          deepgram_result_ms?: number | null
          deepgram_speech_ms?: number | null
          diagnostic_code?: string | null
          end_reason?: string | null
          error_stage?: string | null
          fallback_used?: boolean
          filler_used?: boolean
          first_audio_ms?: number | null
          first_audio_sent_ms?: number | null
          first_interim_ms?: number | null
          first_token_ms?: number | null
          first_token_to_tts_ms?: number | null
          id?: string
          interrupted?: boolean
          language?: string | null
          last_stage?: string | null
          network_type?: string | null
          pipeline_mode?: string
          planned_audio_ms?: number
          playback_end_ms?: number | null
          played_audio_ms?: number
          received_audio_ms?: number
          reconnect_count?: number
          reply_char_count?: number
          request_sent_ms?: number | null
          response_model?: string | null
          response_provider?: string | null
          second_pass_ms?: number | null
          second_pass_used?: boolean
          segments_completed?: number
          segments_planned?: number
          segments_played?: number
          segments_received?: number
          segments_requested?: number
          server_allowance_ms?: number | null
          server_auth_ms?: number | null
          server_config_ms?: number | null
          server_first_token_ms?: number | null
          server_reply_done_ms?: number | null
          session_id?: string | null
          signal_start_ms?: number | null
          speech_end_ms?: number | null
          speech_end_to_first_audio_ms?: number | null
          speech_end_to_transcript_ms?: number | null
          speech_start_ms?: number | null
          status?: string
          text_complete_ms?: number | null
          text_rendered_ms?: number | null
          trace_id?: string | null
          transcript_char_count?: number
          transcript_final_ms?: number | null
          transcript_to_first_token_ms?: number | null
          transcription_end_reason?: string | null
          turn_id?: string | null
          updated_at?: string
          user_id?: string
          voice_engine?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_turn_metrics_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_voice_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_turn_reviews: {
        Row: {
          attempts: number
          build: string | null
          category: string | null
          cause: string | null
          confidence: number | null
          conversation_id: string
          created_at: string
          dialect: Json | null
          error: string | null
          evidence: string | null
          explanation: string | null
          facts: Json | null
          fix: Json | null
          id: string
          issue_id: string | null
          model: string | null
          partial: Json | null
          reasons: string[]
          reference_reply: string | null
          reference_why: string | null
          reply_message_id: string | null
          reviewed_at: string | null
          rubric_version: number
          scores: Json | null
          session_id: string | null
          severity: number | null
          status: string
          suggestion: string | null
          timing: Json | null
          trigger: string
          turn_key: string
          turn_ref: string | null
          user_id: string
          verdict: string | null
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          build?: string | null
          category?: string | null
          cause?: string | null
          confidence?: number | null
          conversation_id: string
          created_at?: string
          dialect?: Json | null
          error?: string | null
          evidence?: string | null
          explanation?: string | null
          facts?: Json | null
          fix?: Json | null
          id?: string
          issue_id?: string | null
          model?: string | null
          partial?: Json | null
          reasons?: string[]
          reference_reply?: string | null
          reference_why?: string | null
          reply_message_id?: string | null
          reviewed_at?: string | null
          rubric_version?: number
          scores?: Json | null
          session_id?: string | null
          severity?: number | null
          status?: string
          suggestion?: string | null
          timing?: Json | null
          trigger: string
          turn_key: string
          turn_ref?: string | null
          user_id: string
          verdict?: string | null
          winner?: string | null
        }
        Update: {
          attempts?: number
          build?: string | null
          category?: string | null
          cause?: string | null
          confidence?: number | null
          conversation_id?: string
          created_at?: string
          dialect?: Json | null
          error?: string | null
          evidence?: string | null
          explanation?: string | null
          facts?: Json | null
          fix?: Json | null
          id?: string
          issue_id?: string | null
          model?: string | null
          partial?: Json | null
          reasons?: string[]
          reference_reply?: string | null
          reference_why?: string | null
          reply_message_id?: string | null
          reviewed_at?: string | null
          rubric_version?: number
          scores?: Json | null
          session_id?: string | null
          severity?: number | null
          status?: string
          suggestion?: string | null
          timing?: Json | null
          trigger?: string
          turn_key?: string
          turn_ref?: string | null
          user_id?: string
          verdict?: string | null
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_turn_reviews_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_turn_reviews_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "rita_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rita_turn_reviews_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_turn_segments: {
        Row: {
          char_count: number
          created_at: string
          error_code: string | null
          first_byte_ms: number | null
          headers_ms: number | null
          http_status: number | null
          id: string
          playback_end_ms: number | null
          playback_start_ms: number | null
          played_audio_ms: number
          provider_ms: number | null
          queued_ms: number | null
          received_bytes: number
          received_ms: number | null
          request_ms: number | null
          segment_index: number
          status: string
          turn_id: string
          updated_at: string
          user_id: string
          voice_engine: string | null
        }
        ComputedFields: never
        Insert: {
          char_count?: number
          created_at?: string
          error_code?: string | null
          first_byte_ms?: number | null
          headers_ms?: number | null
          http_status?: number | null
          id?: string
          playback_end_ms?: number | null
          playback_start_ms?: number | null
          played_audio_ms?: number
          provider_ms?: number | null
          queued_ms?: number | null
          received_bytes?: number
          received_ms?: number | null
          request_ms?: number | null
          segment_index: number
          status?: string
          turn_id: string
          updated_at?: string
          user_id: string
          voice_engine?: string | null
        }
        Update: {
          char_count?: number
          created_at?: string
          error_code?: string | null
          first_byte_ms?: number | null
          headers_ms?: number | null
          http_status?: number | null
          id?: string
          playback_end_ms?: number | null
          playback_start_ms?: number | null
          played_audio_ms?: number
          provider_ms?: number | null
          queued_ms?: number | null
          received_bytes?: number
          received_ms?: number | null
          request_ms?: number | null
          segment_index?: number
          status?: string
          turn_id?: string
          updated_at?: string
          user_id?: string
          voice_engine?: string | null
        }
        Relationships: []
      }
      rita_user_preferences: {
        Row: {
          active_dialect: string
          active_language: string
          auto_save_words: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_dialect?: string
          active_language?: string
          auto_save_words?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          active_dialect?: string
          active_language?: string
          auto_save_words?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rita_v3_events: {
        Row: {
          created_at: string
          event_name: string
          id: number
          metadata: NonNullable<Json>
          session_id: string
          user_id: string
          value_ms: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_name: string
          id?: number
          metadata?: NonNullable<Json>
          session_id: string
          user_id: string
          value_ms?: number | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: number
          metadata?: NonNullable<Json>
          session_id?: string
          user_id?: string
          value_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rita_v3_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_v3_learning_staging: {
        Row: {
          created_at: string
          destination: NonNullable<Json>
          expires_at: string
          id: string
          intent: string
          items: NonNullable<Json>
          saved_at: string | null
          session_id: string
          undone_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination?: NonNullable<Json>
          expires_at?: string
          id?: string
          intent: string
          items?: NonNullable<Json>
          saved_at?: string | null
          session_id: string
          undone_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          destination?: NonNullable<Json>
          expires_at?: string
          id?: string
          intent?: string
          items?: NonNullable<Json>
          saved_at?: string | null
          session_id?: string
          undone_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_v3_learning_staging_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_v3_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_v3_sessions: {
        Row: {
          connected_at: string | null
          conversation_id: string | null
          diagnostic_trace_id: string | null
          dialect_preference: string
          ended_at: string | null
          error_code: string | null
          id: string
          language_preference: string
          model_proof: NonNullable<Json>
          personality: string
          provider_session_id: string | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          conversation_id?: string | null
          diagnostic_trace_id?: string | null
          dialect_preference?: string
          ended_at?: string | null
          error_code?: string | null
          id?: string
          language_preference?: string
          model_proof?: NonNullable<Json>
          personality?: string
          provider_session_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_at?: string | null
          conversation_id?: string | null
          diagnostic_trace_id?: string | null
          dialect_preference?: string
          ended_at?: string | null
          error_code?: string | null
          id?: string
          language_preference?: string
          model_proof?: NonNullable<Json>
          personality?: string
          provider_session_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_v3_sessions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "rita_free_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      rita_voice_sessions: {
        Row: {
          client_label: string | null
          detected_dialect: string | null
          detected_language: string | null
          ended_at: string | null
          id: string
          language_preference: string
          last_active_at: string
          personality: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_label?: string | null
          detected_dialect?: string | null
          detected_language?: string | null
          ended_at?: string | null
          id?: string
          language_preference?: string
          last_active_at?: string
          personality?: string
          started_at?: string
          user_id: string
        }
        Update: {
          client_label?: string | null
          detected_dialect?: string | null
          detected_language?: string | null
          ended_at?: string | null
          id?: string
          language_preference?: string
          last_active_at?: string
          personality?: string
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rita_voice_settings: {
        Row: {
          admin_only_preview: boolean
          cartesia_model: string
          cartesia_voice_id: string
          daily_guard_minutes: number
          default_monthly_minutes: number
          enabled: boolean
          fish_voice_id: string | null
          german_fish_voice_id: string
          groq_model: string
          id: boolean
          monthly_budget_cents: number
          pipeline_mode: string
          response_words: number
          rollout_percent: number
          second_pass_stt: boolean
          stt_engine: string
          tts_provider: string
          updated_at: string
          updated_by: string | null
          voice: string
          voice_engine: string
        }
        ComputedFields: never
        Insert: {
          admin_only_preview?: boolean
          cartesia_model?: string
          cartesia_voice_id?: string
          daily_guard_minutes?: number
          default_monthly_minutes?: number
          enabled?: boolean
          fish_voice_id?: string | null
          german_fish_voice_id?: string
          groq_model?: string
          id?: boolean
          monthly_budget_cents?: number
          pipeline_mode?: string
          response_words?: number
          rollout_percent?: number
          second_pass_stt?: boolean
          stt_engine?: string
          tts_provider?: string
          updated_at?: string
          updated_by?: string | null
          voice?: string
          voice_engine?: string
        }
        Update: {
          admin_only_preview?: boolean
          cartesia_model?: string
          cartesia_voice_id?: string
          daily_guard_minutes?: number
          default_monthly_minutes?: number
          enabled?: boolean
          fish_voice_id?: string | null
          german_fish_voice_id?: string
          groq_model?: string
          id?: boolean
          monthly_budget_cents?: number
          pipeline_mode?: string
          response_words?: number
          rollout_percent?: number
          second_pass_stt?: boolean
          stt_engine?: string
          tts_provider?: string
          updated_at?: string
          updated_by?: string | null
          voice?: string
          voice_engine?: string
        }
        Relationships: []
      }
      rita_voice_usage: {
        Row: {
          created_at: string
          dialect: string | null
          estimated_cost_micros: number
          id: string
          input_audio_ms: number
          input_tokens: number
          language: string | null
          output_audio_ms: number
          output_tokens: number
          premium_voice: boolean
          provider: string
          reply_sha256: string | null
          response_model: string
          session_id: string | null
          speech_generated_at: string | null
          speech_model: string
          status: string
          transcription_model: string
          turn_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dialect?: string | null
          estimated_cost_micros?: number
          id?: string
          input_audio_ms?: number
          input_tokens?: number
          language?: string | null
          output_audio_ms?: number
          output_tokens?: number
          premium_voice?: boolean
          provider?: string
          reply_sha256?: string | null
          response_model?: string
          session_id?: string | null
          speech_generated_at?: string | null
          speech_model?: string
          status?: string
          transcription_model?: string
          turn_id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dialect?: string | null
          estimated_cost_micros?: number
          id?: string
          input_audio_ms?: number
          input_tokens?: number
          language?: string | null
          output_audio_ms?: number
          output_tokens?: number
          premium_voice?: boolean
          provider?: string
          reply_sha256?: string | null
          response_model?: string
          session_id?: string | null
          speech_generated_at?: string | null
          speech_model?: string
          status?: string
          transcription_model?: string
          turn_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rita_voice_usage_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "rita_voice_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_deck_cards: {
        Row: {
          back: string
          created_at: string
          deck_id: string
          front: string
          group_name: string | null
          id: string
          owner_id: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          back: string
          created_at?: string
          deck_id: string
          front: string
          group_name?: string | null
          id?: string
          owner_id: string
          sort?: number
        }
        Update: {
          back?: string
          created_at?: string
          deck_id?: string
          front?: string
          group_name?: string | null
          id?: string
          owner_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "shared_deck_cards_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "shared_decks"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_deck_saves: {
        Row: {
          created_at: string
          deck_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deck_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          deck_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_deck_saves_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "shared_decks"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_decks: {
        Row: {
          audience: string
          card_count: number
          cover: string
          created_at: string
          description: string | null
          emoji: string | null
          id: string
          language: string | null
          owner_id: string
          published: boolean
          rating_avg: number
          rating_count: number
          save_count: number
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          card_count?: number
          cover?: string
          created_at?: string
          description?: string | null
          emoji?: string | null
          id?: string
          language?: string | null
          owner_id: string
          published?: boolean
          rating_avg?: number
          rating_count?: number
          save_count?: number
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          card_count?: number
          cover?: string
          created_at?: string
          description?: string | null
          emoji?: string | null
          id?: string
          language?: string | null
          owner_id?: string
          published?: boolean
          rating_avg?: number
          rating_count?: number
          save_count?: number
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_decks_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      shared_question_items: {
        Row: {
          created_at: string
          explanation: string
          id: string
          options: NonNullable<Json>
          owner_id: string
          set_id: string
          sort: number
          source_type: string
          stem: string
          subject: string | null
          subtopic: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string
          id?: string
          options?: NonNullable<Json>
          owner_id: string
          set_id: string
          sort?: number
          source_type?: string
          stem: string
          subject?: string | null
          subtopic?: string | null
        }
        Update: {
          created_at?: string
          explanation?: string
          id?: string
          options?: NonNullable<Json>
          owner_id?: string
          set_id?: string
          sort?: number
          source_type?: string
          stem?: string
          subject?: string | null
          subtopic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_question_items_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "shared_question_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_question_saves: {
        Row: {
          created_at: string
          set_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          set_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          set_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_question_saves_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "shared_question_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_question_sets: {
        Row: {
          audience: string
          cover: string
          created_at: string
          description: string | null
          emoji: string | null
          id: string
          language: string | null
          owner_id: string
          published: boolean
          question_count: number
          rating_avg: number
          rating_count: number
          save_count: number
          source_type: string
          subject: string | null
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          cover?: string
          created_at?: string
          description?: string | null
          emoji?: string | null
          id?: string
          language?: string | null
          owner_id: string
          published?: boolean
          question_count?: number
          rating_avg?: number
          rating_count?: number
          save_count?: number
          source_type?: string
          subject?: string | null
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          cover?: string
          created_at?: string
          description?: string | null
          emoji?: string | null
          id?: string
          language?: string | null
          owner_id?: string
          published?: boolean
          question_count?: number
          rating_avg?: number
          rating_count?: number
          save_count?: number
          source_type?: string
          subject?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_question_sets_language_fkey"
            columns: ["language"]
            isOneToOne: false
            referencedRelation: "learning_languages"
            referencedColumns: ["code"]
          },
        ]
      }
      site_announcements: {
        Row: {
          accent: string
          active: boolean
          body: string
          button_href: string | null
          button_label: string | null
          created_at: string
          delay_seconds: number
          ends_at: string | null
          frequency: string
          href: string | null
          href_label: string | null
          id: string
          image_url: string | null
          paths: string[]
          pinned: boolean
          secondary_href: string | null
          secondary_label: string | null
          sort: number
          starts_at: string | null
          style: string
          title: string
          trigger: string
          updated_at: string
          urgent: boolean
        }
        ComputedFields: never
        Insert: {
          accent?: string
          active?: boolean
          body?: string
          button_href?: string | null
          button_label?: string | null
          created_at?: string
          delay_seconds?: number
          ends_at?: string | null
          frequency?: string
          href?: string | null
          href_label?: string | null
          id?: string
          image_url?: string | null
          paths?: string[]
          pinned?: boolean
          secondary_href?: string | null
          secondary_label?: string | null
          sort?: number
          starts_at?: string | null
          style?: string
          title?: string
          trigger?: string
          updated_at?: string
          urgent?: boolean
        }
        Update: {
          accent?: string
          active?: boolean
          body?: string
          button_href?: string | null
          button_label?: string | null
          created_at?: string
          delay_seconds?: number
          ends_at?: string | null
          frequency?: string
          href?: string | null
          href_label?: string | null
          id?: string
          image_url?: string | null
          paths?: string[]
          pinned?: boolean
          secondary_href?: string | null
          secondary_label?: string | null
          sort?: number
          starts_at?: string | null
          style?: string
          title?: string
          trigger?: string
          updated_at?: string
          urgent?: boolean
        }
        Relationships: []
      }
      site_images: {
        Row: {
          created_at: string
          key: string
          path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          key?: string
          path?: string
          updated_at?: string
        }
        Relationships: []
      }
      site_secrets: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          brand_style: string
          classic_colors: boolean
          committee_default_storage: string
          committee_qr_link: string | null
          committee_qr_path: string | null
          credit_packs_enabled: boolean
          feature_ai_cards_enabled: boolean
          header_style: string
          home_video_poster_url: string | null
          home_video_url: string | null
          id: boolean
          logo_url: string | null
          offers_page_enabled: boolean
          privacy_ar: string | null
          privacy_en: string | null
          protect_auto_lock_threshold: number
          protect_block_copy: boolean
          protect_block_print: boolean
          protect_blur_on_blur: boolean
          protect_consent_required: boolean
          protect_devtools_guard: boolean
          protect_enabled: boolean
          protect_terms_ar: string | null
          protect_terms_en: string | null
          protect_watermark_opacity: number
          refund_ar: string | null
          refund_en: string | null
          show_signature: boolean
          site_name: string
          study_hub_subtitle: string | null
          study_hub_subtitle_ar: string | null
          study_hub_title: string | null
          study_hub_title_ar: string | null
          study_plan_path: string | null
          study_plan_subtitle: string | null
          study_plan_title: string | null
          tagline: string
          terms_ar: string | null
          terms_en: string | null
          theme: string
          toolkit_free_enabled: boolean
          toolkit_free_plan: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_style?: string
          classic_colors?: boolean
          committee_default_storage?: string
          committee_qr_link?: string | null
          committee_qr_path?: string | null
          credit_packs_enabled?: boolean
          feature_ai_cards_enabled?: boolean
          header_style?: string
          home_video_poster_url?: string | null
          home_video_url?: string | null
          id?: boolean
          logo_url?: string | null
          offers_page_enabled?: boolean
          privacy_ar?: string | null
          privacy_en?: string | null
          protect_auto_lock_threshold?: number
          protect_block_copy?: boolean
          protect_block_print?: boolean
          protect_blur_on_blur?: boolean
          protect_consent_required?: boolean
          protect_devtools_guard?: boolean
          protect_enabled?: boolean
          protect_terms_ar?: string | null
          protect_terms_en?: string | null
          protect_watermark_opacity?: number
          refund_ar?: string | null
          refund_en?: string | null
          show_signature?: boolean
          site_name?: string
          study_hub_subtitle?: string | null
          study_hub_subtitle_ar?: string | null
          study_hub_title?: string | null
          study_hub_title_ar?: string | null
          study_plan_path?: string | null
          study_plan_subtitle?: string | null
          study_plan_title?: string | null
          tagline?: string
          terms_ar?: string | null
          terms_en?: string | null
          theme?: string
          toolkit_free_enabled?: boolean
          toolkit_free_plan?: string
          updated_at?: string
        }
        Update: {
          brand_style?: string
          classic_colors?: boolean
          committee_default_storage?: string
          committee_qr_link?: string | null
          committee_qr_path?: string | null
          credit_packs_enabled?: boolean
          feature_ai_cards_enabled?: boolean
          header_style?: string
          home_video_poster_url?: string | null
          home_video_url?: string | null
          id?: boolean
          logo_url?: string | null
          offers_page_enabled?: boolean
          privacy_ar?: string | null
          privacy_en?: string | null
          protect_auto_lock_threshold?: number
          protect_block_copy?: boolean
          protect_block_print?: boolean
          protect_blur_on_blur?: boolean
          protect_consent_required?: boolean
          protect_devtools_guard?: boolean
          protect_enabled?: boolean
          protect_terms_ar?: string | null
          protect_terms_en?: string | null
          protect_watermark_opacity?: number
          refund_ar?: string | null
          refund_en?: string | null
          show_signature?: boolean
          site_name?: string
          study_hub_subtitle?: string | null
          study_hub_subtitle_ar?: string | null
          study_hub_title?: string | null
          study_hub_title_ar?: string | null
          study_plan_path?: string | null
          study_plan_subtitle?: string | null
          study_plan_title?: string | null
          tagline?: string
          terms_ar?: string | null
          terms_en?: string | null
          theme?: string
          toolkit_free_enabled?: boolean
          toolkit_free_plan?: string
          updated_at?: string
        }
        Relationships: []
      }
      space_announcements: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          pinned: boolean
          space_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          pinned?: boolean
          space_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          pinned?: boolean
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_announcements_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_decks: {
        Row: {
          added_by: string
          created_at: string
          deck_id: string
          folder_id: string | null
          id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string
          created_at?: string
          deck_id: string
          folder_id?: string | null
          id?: string
          space_id: string
        }
        Update: {
          added_by?: string
          created_at?: string
          deck_id?: string
          folder_id?: string | null
          id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_decks_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "shared_decks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_decks_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "space_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_decks_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          sort: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort?: number
          space_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_folders_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_invites: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          max_uses: number | null
          space_id: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          space_id: string
          uses?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          space_id?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "space_invites_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_members: {
        Row: {
          joined_at: string
          muted: boolean
          role: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          muted?: boolean
          role?: string
          space_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          muted?: boolean
          role?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_members_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_messages: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          space_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_messages_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_question_sets: {
        Row: {
          added_by: string | null
          created_at: string
          folder_id: string | null
          set_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          folder_id?: string | null
          set_id: string
          space_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          folder_id?: string | null
          set_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_question_sets_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "space_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_question_sets_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "shared_question_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_question_sets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          chat_enabled: boolean
          color: string
          created_at: string
          description: string | null
          discoverable: boolean
          emoji: string | null
          id: string
          image_url: string | null
          kind: string
          name: string
          owner_id: string
          updated_at: string
          who_can_add_decks: string
          who_can_post: string
        }
        ComputedFields: never
        Insert: {
          chat_enabled?: boolean
          color?: string
          created_at?: string
          description?: string | null
          discoverable?: boolean
          emoji?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          name: string
          owner_id?: string
          updated_at?: string
          who_can_add_decks?: string
          who_can_post?: string
        }
        Update: {
          chat_enabled?: boolean
          color?: string
          created_at?: string
          description?: string | null
          discoverable?: boolean
          emoji?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          name?: string
          owner_id?: string
          updated_at?: string
          who_can_add_decks?: string
          who_can_post?: string
        }
        Relationships: []
      }
      special_offers: {
        Row: {
          accent: string
          badge: string
          bullets: string[]
          created_at: string
          duration_days: number
          id: string
          image_url: string | null
          is_active: boolean
          plan_slug: string
          requires_code: boolean
          slug: string
          sort: number
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent?: string
          badge?: string
          bullets?: string[]
          created_at?: string
          duration_days?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          plan_slug: string
          requires_code?: boolean
          slug: string
          sort?: number
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          accent?: string
          badge?: string
          bullets?: string[]
          created_at?: string
          duration_days?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          plan_slug?: string
          requires_code?: boolean
          slug?: string
          sort?: number
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      study_days: {
        Row: {
          cards: number
          correct: number
          day: string
          frozen: boolean
          goal_met: boolean
          ms: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cards?: number
          correct?: number
          day: string
          frozen?: boolean
          goal_met?: boolean
          ms?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          cards?: number
          correct?: number
          day?: string
          frozen?: boolean
          goal_met?: boolean
          ms?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_exams: {
        Row: {
          created_at: string
          id: string
          location: string | null
          notes: string | null
          starts_at: string
          subject: string | null
          subject_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location?: string | null
          notes?: string | null
          starts_at: string
          subject?: string | null
          subject_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location?: string | null
          notes?: string | null
          starts_at?: string
          subject?: string | null
          subject_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_hub_tiles: {
        Row: {
          created_at: string
          description: string | null
          description_ar: string | null
          external: boolean
          hidden: boolean
          href: string
          icon: string
          id: string
          label: string
          label_ar: string | null
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          description_ar?: string | null
          external?: boolean
          hidden?: boolean
          href?: string
          icon?: string
          id?: string
          label: string
          label_ar?: string | null
          sort?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          description_ar?: string | null
          external?: boolean
          hidden?: boolean
          href?: string
          icon?: string
          id?: string
          label?: string
          label_ar?: string | null
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      study_prefs: {
        Row: {
          created_at: string
          daily_goal: number
          freeze_week: string | null
          freezes_left: number
          new_per_day: number
          retention: number
          review_cap: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_goal?: number
          freeze_week?: string | null
          freezes_left?: number
          new_per_day?: number
          retention?: number
          review_cap?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          daily_goal?: number
          freeze_week?: string | null
          freezes_left?: number
          new_per_day?: number
          retention?: number
          review_cap?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_questions: {
        Row: {
          concept: string
          created_at: string
          difficulty: string
          explanation: string
          flagged: boolean
          id: string
          options: NonNullable<Json>
          position: number
          source_job_id: string | null
          stem: string
          subject: string
          subtopic: string
          summary_table: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concept?: string
          created_at?: string
          difficulty?: string
          explanation?: string
          flagged?: boolean
          id?: string
          options?: NonNullable<Json>
          position?: number
          source_job_id?: string | null
          stem: string
          subject: string
          subtopic?: string
          summary_table?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          concept?: string
          created_at?: string
          difficulty?: string
          explanation?: string
          flagged?: boolean
          id?: string
          options?: NonNullable<Json>
          position?: number
          source_job_id?: string | null
          stem?: string
          subject?: string
          subtopic?: string
          summary_table?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_questions_source_job_id_fkey"
            columns: ["source_job_id"]
            isOneToOne: false
            referencedRelation: "archive_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      study_state: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          user_id: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      subject_groups: {
        Row: {
          course_id: string
          created_at: string
          id: string
          name: string
          owner_user_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          name: string
          owner_user_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          name?: string
          owner_user_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_groups_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          access_level: Database["public"]["Enums"]["subject_access"]
          created_at: string
          group_id: string
          id: string
          name: string
          owner_user_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_level?: Database["public"]["Enums"]["subject_access"]
          created_at?: string
          group_id: string
          id?: string
          name: string
          owner_user_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          access_level?: Database["public"]["Enums"]["subject_access"]
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          owner_user_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "subject_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          paddle_customer_id: string | null
          paddle_subscription_id: string
          plan_slug: string | null
          price_id: string | null
          product_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id: string
          plan_slug?: string | null
          price_id?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id?: string
          plan_slug?: string | null
          price_id?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      summaries: {
        Row: {
          author_name: string | null
          content: NonNullable<Json>
          cover_scheme: string
          created_at: string
          id: string
          is_example: boolean
          is_public: boolean
          length_preset: string
          share_slug: string | null
          source_ref: NonNullable<Json>
          source_type: string
          subtitle: string | null
          title: string
          tone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          content?: NonNullable<Json>
          cover_scheme?: string
          created_at?: string
          id?: string
          is_example?: boolean
          is_public?: boolean
          length_preset?: string
          share_slug?: string | null
          source_ref?: NonNullable<Json>
          source_type: string
          subtitle?: string | null
          title: string
          tone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          author_name?: string | null
          content?: NonNullable<Json>
          cover_scheme?: string
          created_at?: string
          id?: string
          is_example?: boolean
          is_public?: boolean
          length_preset?: string
          share_slug?: string | null
          source_ref?: NonNullable<Json>
          source_type?: string
          subtitle?: string | null
          title?: string
          tone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_channels: {
        Row: {
          created_at: string
          href: string
          icon: string
          id: string
          kind: string
          label_ar: string
          label_en: string
          sort_order: number
          updated_at: string
          value: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          href?: string
          icon?: string
          id?: string
          kind?: string
          label_ar?: string
          label_en?: string
          sort_order?: number
          updated_at?: string
          value?: string
          visible?: boolean
        }
        Update: {
          created_at?: string
          href?: string
          icon?: string
          id?: string
          kind?: string
          label_ar?: string
          label_en?: string
          sort_order?: number
          updated_at?: string
          value?: string
          visible?: boolean
        }
        Relationships: []
      }
      support_requests: {
        Row: {
          admin_notes: string
          category: string
          created_at: string
          email: string
          id: string
          message: string
          name: string
          status: string
          subject: string
          ticket_no: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string
          category?: string
          created_at?: string
          email?: string
          id?: string
          message: string
          name?: string
          status?: string
          subject?: string
          ticket_no?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_notes?: string
          category?: string
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          status?: string
          subject?: string
          ticket_no?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      support_settings: {
        Row: {
          categories: NonNullable<Json>
          channels_enabled: boolean
          created_at: string
          form_enabled: boolean
          id: boolean
          intro_text_ar: string
          intro_text_en: string
          intro_title_ar: string
          intro_title_en: string
          notify_email: string
          notify_enabled: boolean
          page_enabled: boolean
          response_note_ar: string
          response_note_en: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categories?: NonNullable<Json>
          channels_enabled?: boolean
          created_at?: string
          form_enabled?: boolean
          id?: boolean
          intro_text_ar?: string
          intro_text_en?: string
          intro_title_ar?: string
          intro_title_en?: string
          notify_email?: string
          notify_enabled?: boolean
          page_enabled?: boolean
          response_note_ar?: string
          response_note_en?: string
          updated_at?: string
        }
        Update: {
          categories?: NonNullable<Json>
          channels_enabled?: boolean
          created_at?: string
          form_enabled?: boolean
          id?: boolean
          intro_text_ar?: string
          intro_text_en?: string
          intro_title_ar?: string
          intro_title_en?: string
          notify_email?: string
          notify_enabled?: boolean
          page_enabled?: boolean
          response_note_ar?: string
          response_note_en?: string
          updated_at?: string
        }
        Relationships: []
      }
      toolkit_claims: {
        Row: {
          code_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          offer_id: string | null
          plan_slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          offer_id?: string | null
          plan_slug: string
          user_id: string
        }
        Update: {
          code_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          offer_id?: string | null
          plan_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "toolkit_claims_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "toolkit_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "toolkit_claims_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "special_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      toolkit_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          label: string | null
          max_uses: number | null
          offer_id: string | null
          plan_slug: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          max_uses?: number | null
          offer_id?: string | null
          plan_slug: string
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          max_uses?: number | null
          offer_id?: string | null
          plan_slug?: string
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "toolkit_codes_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "special_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_counters: {
        Row: {
          ai_questions: number
          all_in_one_lectures: number
          all_in_one_questions: number
          archive_questions: number
          calendar_items: number
          flashcards: number
          groups: number
          period: string
          rita_questions: number
          summaries: number
          todo_tasks: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_questions?: number
          all_in_one_lectures?: number
          all_in_one_questions?: number
          archive_questions?: number
          calendar_items?: number
          flashcards?: number
          groups?: number
          period: string
          rita_questions?: number
          summaries?: number
          todo_tasks?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_questions?: number
          all_in_one_lectures?: number
          all_in_one_questions?: number
          archive_questions?: number
          calendar_items?: number
          flashcards?: number
          groups?: number
          period?: string
          rita_questions?: number
          summaries?: number
          todo_tasks?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_book_adds: {
        Row: {
          added_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_books: {
        Row: {
          created_at: string
          file_path: string
          id: string
          page_count: number | null
          size_bytes: number
          slot: number
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          page_count?: number | null
          size_bytes: number
          slot: number
          status?: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          page_count?: number | null
          size_bytes?: number
          slot?: number
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_courses: {
        Row: {
          course_id: string
          created_at: string
          granted_by: string | null
          granted_reason: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          granted_by?: string | null
          granted_reason?: string | null
          id?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          granted_by?: string | null
          granted_reason?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_devices: {
        Row: {
          device_id: string
          first_seen_at: string
          id: string
          ip: string | null
          last_seen_at: string
          nickname: string | null
          platform: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          device_id: string
          first_seen_at?: string
          id?: string
          ip?: string | null
          last_seen_at?: string
          nickname?: string | null
          platform?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          device_id?: string
          first_seen_at?: string
          id?: string
          ip?: string | null
          last_seen_at?: string
          nickname?: string | null
          platform?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_group_members: {
        Row: {
          created_at: string
          group_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "user_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_groups: {
        Row: {
          color: string
          course_id: string | null
          created_at: string
          id: string
          kind: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          course_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name: string
          updated_at?: string
        }
        Update: {
          color?: string
          course_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_groups_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_lecture_courses: {
        Row: {
          course_id: string
          granted_at: string
          granted_reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          granted_at?: string
          granted_reason?: string | null
          user_id: string
        }
        Update: {
          course_id?: string
          granted_at?: string
          granted_reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_lecture_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_login_events: {
        Row: {
          id: string
          occurred_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          occurred_at?: string
          user_id: string
        }
        Update: {
          id?: string
          occurred_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_plans: {
        Row: {
          plan_slug: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          plan_slug?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          plan_slug?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_plans_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          last_seen_at: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          started_at?: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      voice_board_charges: {
        Row: {
          created_at: string
          id: string
          milliseconds: number
          period_key: string
          ref: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          milliseconds: number
          period_key: string
          ref: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          milliseconds?: number
          period_key?: string
          ref?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      book_featured_now: {
        Row: {
          id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string | null
        }
        Update: {
          id?: string | null
        }
        Relationships: []
      }
      book_shelves_now: {
        Row: {
          created_at: string | null
          ends_at: string | null
          id: string | null
          name_ar: string | null
          name_en: string | null
          sort: number | null
          starts_at: string | null
          visible: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          ends_at?: string | null
          id?: string | null
          name_ar?: string | null
          name_en?: string | null
          sort?: number | null
          starts_at?: string | null
          visible?: boolean | null
        }
        Update: {
          created_at?: string | null
          ends_at?: string | null
          id?: string | null
          name_ar?: string | null
          name_en?: string | null
          sort?: number | null
          starts_at?: string | null
          visible?: boolean | null
        }
        Relationships: []
      }
      site_images_public: {
        Row: {
          key: string | null
          path: string | null
        }
        ComputedFields: never
        Insert: {
          key?: string | null
          path?: string | null
        }
        Update: {
          key?: string | null
          path?: string | null
        }
        Relationships: []
      }
      site_settings_public: {
        Row: {
          brand_style: string | null
          classic_colors: boolean | null
          committee_default_storage: string | null
          committee_qr_link: string | null
          committee_qr_path: string | null
          credit_packs_enabled: boolean | null
          feature_ai_cards_enabled: boolean | null
          header_style: string | null
          home_video_poster_url: string | null
          home_video_url: string | null
          id: boolean | null
          logo_url: string | null
          offers_page_enabled: boolean | null
          privacy_ar: string | null
          privacy_en: string | null
          protect_auto_lock_threshold: number | null
          protect_block_copy: boolean | null
          protect_block_print: boolean | null
          protect_blur_on_blur: boolean | null
          protect_consent_required: boolean | null
          protect_devtools_guard: boolean | null
          protect_enabled: boolean | null
          protect_terms_ar: string | null
          protect_terms_en: string | null
          protect_watermark_opacity: number | null
          refund_ar: string | null
          refund_en: string | null
          show_signature: boolean | null
          site_name: string | null
          study_hub_subtitle: string | null
          study_hub_subtitle_ar: string | null
          study_hub_title: string | null
          study_hub_title_ar: string | null
          study_plan_path: string | null
          study_plan_subtitle: string | null
          study_plan_title: string | null
          tagline: string | null
          terms_ar: string | null
          terms_en: string | null
          theme: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          brand_style?: string | null
          classic_colors?: boolean | null
          committee_default_storage?: string | null
          committee_qr_link?: string | null
          committee_qr_path?: string | null
          credit_packs_enabled?: boolean | null
          feature_ai_cards_enabled?: boolean | null
          header_style?: string | null
          home_video_poster_url?: string | null
          home_video_url?: string | null
          id?: boolean | null
          logo_url?: string | null
          offers_page_enabled?: boolean | null
          privacy_ar?: string | null
          privacy_en?: string | null
          protect_auto_lock_threshold?: number | null
          protect_block_copy?: boolean | null
          protect_block_print?: boolean | null
          protect_blur_on_blur?: boolean | null
          protect_consent_required?: boolean | null
          protect_devtools_guard?: boolean | null
          protect_enabled?: boolean | null
          protect_terms_ar?: string | null
          protect_terms_en?: string | null
          protect_watermark_opacity?: number | null
          refund_ar?: string | null
          refund_en?: string | null
          show_signature?: boolean | null
          site_name?: string | null
          study_hub_subtitle?: string | null
          study_hub_subtitle_ar?: string | null
          study_hub_title?: string | null
          study_hub_title_ar?: string | null
          study_plan_path?: string | null
          study_plan_subtitle?: string | null
          study_plan_title?: string | null
          tagline?: string | null
          terms_ar?: string | null
          terms_en?: string | null
          theme?: string | null
          updated_at?: string | null
        }
        Update: {
          brand_style?: string | null
          classic_colors?: boolean | null
          committee_default_storage?: string | null
          committee_qr_link?: string | null
          committee_qr_path?: string | null
          credit_packs_enabled?: boolean | null
          feature_ai_cards_enabled?: boolean | null
          header_style?: string | null
          home_video_poster_url?: string | null
          home_video_url?: string | null
          id?: boolean | null
          logo_url?: string | null
          offers_page_enabled?: boolean | null
          privacy_ar?: string | null
          privacy_en?: string | null
          protect_auto_lock_threshold?: number | null
          protect_block_copy?: boolean | null
          protect_block_print?: boolean | null
          protect_blur_on_blur?: boolean | null
          protect_consent_required?: boolean | null
          protect_devtools_guard?: boolean | null
          protect_enabled?: boolean | null
          protect_terms_ar?: string | null
          protect_terms_en?: string | null
          protect_watermark_opacity?: number | null
          refund_ar?: string | null
          refund_en?: string | null
          show_signature?: boolean | null
          site_name?: string | null
          study_hub_subtitle?: string | null
          study_hub_subtitle_ar?: string | null
          study_hub_title?: string | null
          study_hub_title_ar?: string | null
          study_plan_path?: string | null
          study_plan_subtitle?: string | null
          study_plan_title?: string | null
          tagline?: string | null
          terms_ar?: string | null
          terms_en?: string | null
          theme?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      support_settings_public: {
        Row: {
          categories: Json | null
          channels_enabled: boolean | null
          created_at: string | null
          form_enabled: boolean | null
          id: boolean | null
          intro_text_ar: string | null
          intro_text_en: string | null
          intro_title_ar: string | null
          intro_title_en: string | null
          page_enabled: boolean | null
          response_note_ar: string | null
          response_note_en: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          categories?: Json | null
          channels_enabled?: boolean | null
          created_at?: string | null
          form_enabled?: boolean | null
          id?: boolean | null
          intro_text_ar?: string | null
          intro_text_en?: string | null
          intro_title_ar?: string | null
          intro_title_en?: string | null
          page_enabled?: boolean | null
          response_note_ar?: string | null
          response_note_en?: string | null
          updated_at?: string | null
        }
        Update: {
          categories?: Json | null
          channels_enabled?: boolean | null
          created_at?: string | null
          form_enabled?: boolean | null
          id?: boolean | null
          intro_text_ar?: string | null
          intro_text_en?: string | null
          intro_title_ar?: string | null
          intro_title_en?: string | null
          page_enabled?: boolean | null
          response_note_ar?: string | null
          response_note_en?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      account_active: { Args: { _user_id: string }; Returns: boolean }
      activate_user_plan: {
        Args: { _plan_slug: string; _user_id: string }
        Returns: boolean
      }
      admin_deck_ratings: {
        Args: { _deck_id: string }
        Returns: {
          created_at: string
          email: string
          note: string
          space_id: string
          stars: number
          under_review: boolean
          username: string
        }[]
      }
      admin_get_user_roles: {
        Args: { _user_id: string }
        Returns: {
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      admin_grant_lecture_course: {
        Args: { _course_id: string; _user_id: string }
        Returns: undefined
      }
      admin_grant_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_group_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          group_id: string
          member_count: number
        }[]
      }
      admin_list_all_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          device_limit: number
          email: string
          full_name: string
          id: string
          phone: string
          roles: string[]
          username: string
        }[]
      }
      admin_list_group_members: {
        Args: { _group_id: string }
        Returns: {
          email: string
          full_name: string
          user_id: string
          username: string
        }[]
      }
      admin_list_lecture_course_users: {
        Args: { _course_id: string }
        Returns: {
          email: string
          full_name: string
          user_id: string
          username: string
        }[]
      }
      admin_list_role_members: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: {
          email: string
          full_name: string
          user_id: string
          username: string
        }[]
      }
      admin_list_spaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          chat_enabled: boolean
          color: string
          created_at: string
          decks: number
          description: string
          discoverable: boolean
          emoji: string
          id: string
          kind: string
          last_activity: string
          members: number
          messages: number
          name: string
          owner_email: string
          owner_id: string
          owner_name: string
          owner_username: string
        }[]
      }
      admin_marketing_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_people_course_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          course_id: string
          owners: number
          price: number
          revenue_cents: number
          title: string
        }[]
      }
      admin_people_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          courses: number
          created_at: string
          email: string
          full_name: string
          id: string
          kit_expires_at: string
          kit_name: string
          kit_slug: string
          last_seen: string
          lock_reason: string
          lock_until: string
          locked_at: string
          login_count: number
          paid_cents: number
          phone: string
          plan_name: string
          plan_slug: string
          roles: string[]
          username: string
          verified: boolean
        }[]
      }
      admin_people_insights: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_people_online: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          last_seen_at: string
          minutes_active: number
          plan_name: string
          plan_slug: string
          started_at: string
          user_id: string
          username: string
        }[]
      }
      admin_people_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_people_pulse: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_people_retention: {
        Args: Record<PropertyKey, never>
        Returns: {
          cohort: string
          size: number
          w0: number
          w1: number
          w2: number
          w3: number
        }[]
      }
      admin_people_timeseries: {
        Args: { _days?: number }
        Returns: {
          active_users: number
          day: string
          logins: number
          signups: number
        }[]
      }
      admin_person_history: { Args: { _user_id: string }; Returns: Json }
      admin_revoke_lecture_course: {
        Args: { _course_id: string; _user_id: string }
        Returns: undefined
      }
      admin_revoke_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_server_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_space_action: {
        Args: {
          _action: string
          _reason?: string
          _space_id: string
          _target?: string
        }
        Returns: undefined
      }
      admin_space_deck_cards: {
        Args: { _deck_id: string }
        Returns: {
          back: string
          front: string
          group_name: string
          id: string
          sort: number
        }[]
      }
      admin_space_detail: { Args: { _space_id: string }; Returns: Json }
      admin_support_notify: {
        Args: Record<PropertyKey, never>
        Returns: {
          notify_email: string
          notify_enabled: boolean
        }[]
      }
      admin_users_with_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          kit_expires_at: string
          kit_name: string
          kit_slug: string
          last_seen: string
          plan_name: string
          plan_slug: string
          roles: string[]
          username: string
        }[]
      }
      answer_path_quiz: {
        Args: {
          p_choice: number
          p_index: number
          p_item: string
          p_version: string
        }
        Returns: Json
      }
      book_card: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["books"]["Row"],
            Database["public"]["Tables"]["books"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      book_highlights_put: {
        Args: {
          p_book: string
          p_color: string
          p_end: number
          p_note: string
          p_page: number
          p_quote: string
          p_replace?: string[]
          p_start: number
        }
        Returns: {
          book_id: string
          color: string
          created_at: string
          end_at: number
          id: string
          note: string | null
          page: number
          quote: string
          start_at: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "book_highlights"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      book_in_period: {
        Args: { p_at: string; p_from: string; p_until: string }
        Returns: boolean
      }
      book_is_published: { Args: { p_book: string }; Returns: boolean }
      book_isbn: { Args: { p: string }; Returns: string }
      book_key: { Args: { p: string }; Returns: string }
      book_length: { Args: { p_pages: number }; Returns: string }
      book_numbers_add: {
        Args: {
          p_book: string
          p_day: string
          p_favorites: number
          p_rating_count: number
          p_rating_sum: number
          p_ratings: number
          p_reads: number
          p_views: number
        }
        Returns: undefined
      }
      book_publish_issues: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["books"]["Row"],
            Database["public"]["Tables"]["books"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      book_rating_mean: { Args: Record<PropertyKey, never>; Returns: number }
      book_search_norm: { Args: { p: string }; Returns: string }
      books_analytics: { Args: { p_days?: number }; Returns: Json }
      books_browse: {
        Args: {
          p_as_of?: string
          p_categories?: string[]
          p_context?: string
          p_favorites?: boolean
          p_languages?: string[]
          p_lengths?: string[]
          p_levels?: string[]
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_seed?: string
          p_sort?: string
          p_tags?: string[]
        }
        Returns: Json
      }
      books_bulk_update: {
        Args: {
          p_action: string
          p_category?: string
          p_ids: string[]
          p_tag?: string
        }
        Returns: Json
      }
      books_delete_category: {
        Args: { p_category: string; p_move_to?: string }
        Returns: number
      }
      books_discover: {
        Args: { p_as_of?: string; p_per?: number; p_seed?: string }
        Returns: Json
      }
      books_favorite: {
        Args: { p_book: string; p_on: boolean }
        Returns: boolean
      }
      books_import: {
        Args: {
          p_dry_run?: boolean
          p_file_name?: string
          p_on_duplicate?: string
          p_operation: string
          p_rows: Json
        }
        Returns: Json
      }
      books_popular: {
        Args: { p_as_of?: string; p_per?: number }
        Returns: Json
      }
      books_rate: { Args: { p_book: string; p_rating: number }; Returns: Json }
      books_read_at: { Args: { p_as_of: string }; Returns: string }
      books_require_admin: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      books_search_pages: {
        Args: { p_book: string; p_query: string }
        Returns: {
          page: number
          snippet: string
        }[]
      }
      books_set_featured: {
        Args: { p_book: string; p_from?: string; p_until?: string }
        Returns: undefined
      }
      books_take_my_study_quota: {
        Args: {
          p_action: string
          p_book: string
          p_group: string
          p_page: number
          p_request: string
          p_selection_len: number
        }
        Returns: Json
      }
      books_take_study_quota: {
        Args: {
          p_action: string
          p_book: string
          p_group: string
          p_page: number
          p_request: string
          p_selection_len: number
        }
        Returns: Json
      }
      books_track: {
        Args: { p_book: string; p_kind: string }
        Returns: boolean
      }
      bump_deck_saves: { Args: { _deck_id: string }; Returns: undefined }
      bump_question_set_saves: { Args: { _set_id: string }; Returns: undefined }
      bump_usage: {
        Args: { _kind: string; _n?: number; _user_id: string }
        Returns: undefined
      }
      can_access_committee_subject: {
        Args: { _subject_id: string }
        Returns: boolean
      }
      can_manage_space: {
        Args: { _space_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_question_set: {
        Args: { _set_id: string; _user_id: string }
        Returns: boolean
      }
      cancel_user_subscription: {
        Args: { _paddle_sub_id: string; _user_id: string }
        Returns: boolean
      }
      claim_offer: {
        Args: { _code?: string; _offer_id: string }
        Returns: Json
      }
      claim_toolkit: { Args: { _code?: string }; Returns: Json }
      create_space: {
        Args: {
          _color: string
          _description: string
          _emoji: string
          _kind: string
          _name: string
        }
        Returns: string
      }
      deck_in_my_space: {
        Args: { _deck_id: string; _user_id: string }
        Returns: boolean
      }
      deck_rating_summary: {
        Args: { _deck_id: string; _space_id?: string }
        Returns: Json
      }
      effective_plan: { Args: { _user_id: string }; Returns: Json }
      effective_plan_slug: { Args: { _user_id: string }; Returns: string }
      emith_board_take: {
        Args: { p_amount: number; p_ref: string; p_session: string }
        Returns: Json
      }
      emith_bought_left: { Args: { p_user: string }; Returns: number }
      emith_pack_grant: {
        Args: {
          p_environment: string
          p_pack: string
          p_quantity?: number
          p_transaction: string
          p_user: string
        }
        Returns: Json
      }
      ensure_lq_default_bucket: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      free_talk_bind: {
        Args: { p_call: string; p_session: string }
        Returns: boolean
      }
      free_talk_budget: { Args: { p_user: string }; Returns: Json }
      free_talk_budget_mine: { Args: Record<PropertyKey, never>; Returns: Json }
      free_talk_claim: { Args: { p_session: string }; Returns: Json }
      free_talk_close: {
        Args: { p_session: string; p_user: string }
        Returns: Json
      }
      free_talk_reserve: {
        Args: { p_free?: boolean; p_session: string; p_user: string }
        Returns: Json
      }
      free_talk_settle: { Args: { p_session: string }; Returns: boolean }
      get_course_real_counts: {
        Args: { _course_ids: string[] }
        Returns: {
          course_id: string
          questions_count: number
          subjects_count: number
        }[]
      }
      get_email_by_username: { Args: { _username: string }; Returns: string }
      get_subject_question_counts: {
        Args: { _subject_ids: string[] }
        Returns: {
          cnt: number
          subject_id: string
        }[]
      }
      groq_request_rate_limits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      groq_request_status: { Args: Record<PropertyKey, never>; Returns: Json }
      groq_request_status_for: { Args: { p_user: string }; Returns: Json }
      groq_request_take: { Args: Record<PropertyKey, never>; Returns: Json }
      groq_request_take_for:
        | { Args: { p_user: string }; Returns: Json }
        | { Args: { p_amount: number; p_user: string }; Returns: Json }
      groq_request_take_many: { Args: { p_amount: number }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      head_search_users: {
        Args: { _query: string }
        Returns: {
          email: string
          full_name: string
          id: string
          username: string
        }[]
      }
      is_space_member: {
        Args: { _space_id: string; _user_id: string }
        Returns: boolean
      }
      join_space_by_code: { Args: { _code: string }; Returns: string }
      mark_announcement_seen: {
        Args: { _clicked?: boolean; _id: string }
        Returns: undefined
      }
      merge_cap: { Args: { _a: number; _b: number }; Returns: number }
      my_announcements: {
        Args: Record<PropertyKey, never>
        Returns: {
          accent: string
          active: boolean
          body: string
          button_href: string | null
          button_label: string | null
          created_at: string
          delay_seconds: number
          ends_at: string | null
          frequency: string
          href: string | null
          href_label: string | null
          id: string
          image_url: string | null
          paths: string[]
          pinned: boolean
          secondary_href: string | null
          secondary_label: string | null
          sort: number
          starts_at: string | null
          style: string
          title: string
          trigger: string
          updated_at: string
          urgent: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "site_announcements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_plan_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      my_spaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          chat_enabled: boolean
          color: string
          decks: number
          description: string
          emoji: string
          id: string
          image_url: string
          kind: string
          members: number
          name: string
          owner_id: string
          role: string
        }[]
      }
      offers_list: { Args: Record<PropertyKey, never>; Returns: Json }
      preview_path_quiz: {
        Args: { p_count: number; p_topics: string[] }
        Returns: Json
      }
      publish_path_quiz: {
        Args: { p_item: string; p_questions: Json; p_title: string }
        Returns: undefined
      }
      push_audience_count: { Args: { _group_ids: string[] }; Returns: number }
      push_audience_devices: {
        Args: { _group_ids: string[] }
        Returns: {
          auth: string
          endpoint: string
          lang: string
          p256dh: string
          user_id: string
        }[]
      }
      question_set_rating_summary: {
        Args: { _set_id: string; _space_id?: string }
        Returns: Json
      }
      quota_plan_slug: { Args: { p_user: string }; Returns: string }
      rate_deck: {
        Args: {
          _deck_id: string
          _note?: string
          _space_id?: string
          _stars: number
        }
        Returns: undefined
      }
      rate_question_set: {
        Args: {
          _note?: string
          _set_id: string
          _space_id?: string
          _stars: number
        }
        Returns: undefined
      }
      read_path_quiz: { Args: { p_item: string }; Returns: Json }
      remove_user_card_and_cancel_auto_renew: {
        Args: { _card_id: string; _user_id: string }
        Returns: boolean
      }
      revoke_golden_user: { Args: { _user_id: string }; Returns: undefined }
      rita_confirm_blank_page: {
        Args: { p_curriculum_id: string; p_page_no: number }
        Returns: undefined
      }
      rita_curriculum_page_report: {
        Args: { p_curriculum_id: string }
        Returns: {
          blank_confirmed: boolean
          page_no: number
          text_len: number
          transcribed: boolean
        }[]
      }
      rita_keep_recent_conversations: {
        Args: { _keep?: number; _user_id: string }
        Returns: number
      }
      rita_review_claim: {
        Args: { p_conversation: string; p_seconds: number }
        Returns: boolean
      }
      rita_review_release: {
        Args: { p_conversation: string }
        Returns: undefined
      }
      rita_review_wake: {
        Args: { p_conversation: string; p_depth?: number }
        Returns: undefined
      }
      rita_set_lesson_path_orders: {
        Args: { p_orders: Json }
        Returns: undefined
      }
      rita_set_path_layout: {
        Args: { p_items: Json; p_lessons: Json }
        Returns: undefined
      }
      rita_study_take_quota: {
        Args: {
          _action: string
          _block_ids: string[]
          _channel: string
          _guide_id: string
          _lesson_id: string
          _note?: string
          _quota_group: string
          _request_id: string
          _selection_len: number
        }
        Returns: Json
      }
      rita_voice_usage_totals: {
        Args: { _user_id: string }
        Returns: {
          global_month_micros: number
          used_month_ms: number
          used_today_ms: number
        }[]
      }
      save_lq_generation: {
        Args: {
          _difficulty: string
          _key_points: Json
          _lecture_id?: string
          _questions: Json
          _source_name: string
          _subtopic_id: string
          _title: string
        }
        Returns: string
      }
      search_users_for_group: {
        Args: { _exclude: string; _query: string }
        Returns: {
          email: string
          full_name: string
          id: string
          username: string
        }[]
      }
      set_learning_language: { Args: { p_code: string }; Returns: Json }
      space_can_add_decks: {
        Args: { _space_id: string; _user_id: string }
        Returns: boolean
      }
      space_can_post: {
        Args: { _space_id: string; _user_id: string }
        Returns: boolean
      }
      space_chat_on: { Args: { _space_id: string }; Returns: boolean }
      space_members_view: {
        Args: { _space_id: string }
        Returns: {
          avatar_url: string
          full_name: string
          joined_at: string
          role: string
          user_id: string
          username: string
        }[]
      }
      space_preview: { Args: { _code: string }; Returns: Json }
      space_role: {
        Args: { _space_id: string; _user_id: string }
        Returns: string
      }
      sync_golden_user: { Args: { _user_id: string }; Returns: undefined }
      toolkit_offer: { Args: Record<PropertyKey, never>; Returns: Json }
      user_books_lock_file: { Args: { p_path: string }; Returns: boolean }
      user_in_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      user_owns_any_german_course: {
        Args: { _user_id: string }
        Returns: boolean
      }
      vault_tables: {
        Args: Record<PropertyKey, never>
        Returns: {
          depth: number
          name: string
        }[]
      }
      voice_board_charge: {
        Args: { p_ms: number; p_ref: string; p_user: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user" | "committee" | "golden" | "committee_head"
      coupon_discount_type: "percent" | "fixed"
      package_type: "individual" | "group"
      subject_access: "paid" | "free_logged_in" | "free_public"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "committee", "golden", "committee_head"],
      coupon_discount_type: ["percent", "fixed"],
      package_type: ["individual", "group"],
      subject_access: ["paid", "free_logged_in", "free_public"],
    },
  },
} as const
