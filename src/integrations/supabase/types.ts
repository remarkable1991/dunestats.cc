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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_merges: {
        Row: {
          closed_email: string | null
          closed_providers: string[]
          closed_user_id: string
          closed_username: string | null
          created_at: string
          id: string
          kept_user_id: string
          login_closed_at: string | null
          moved: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          closed_email?: string | null
          closed_providers?: string[]
          closed_user_id: string
          closed_username?: string | null
          created_at?: string
          id?: string
          kept_user_id: string
          login_closed_at?: string | null
          moved?: NonNullable<Json>
        }
        Update: {
          closed_email?: string | null
          closed_providers?: string[]
          closed_user_id?: string
          closed_username?: string | null
          created_at?: string
          id?: string
          kept_user_id?: string
          login_closed_at?: string | null
          moved?: NonNullable<Json>
        }
        Relationships: []
      }
      active_async_matches: {
        Row: {
          auto_start_at: string | null
          board_type: string | null
          channel_id: string
          created_at: string
          discord_usernames: string[] | null
          expansions: string[] | null
          expected_player_keys: string[] | null
          expires_at: string | null
          guest_players: string[] | null
          guild_id: string
          host_id: string
          id: number
          is_league: boolean
          last_prompted_at: string | null
          league_status: string | null
          linked_game_id: string | null
          lobby_password: string | null
          match_id: string | null
          message_id: string
          message_text: string
          mode: string | null
          modules: string[] | null
          notify_user_ids: string[] | null
          player_ids: string[] | null
          season_id: number | null
          season_num: number | null
          started_at: string | null
          status: string
          unreported_thread_id: string | null
          web_host_id: string | null
          web_player_ids: string[] | null
          web_player_names: string[] | null
          lfg_roster_tokens: string[] | null
        }
        ComputedFields: "lfg_roster_tokens"
        Insert: {
          auto_start_at?: string | null
          board_type?: string | null
          channel_id: string
          created_at?: string
          discord_usernames?: string[] | null
          expansions?: string[] | null
          expected_player_keys?: string[] | null
          expires_at?: string | null
          guest_players?: string[] | null
          guild_id: string
          host_id: string
          id?: number
          is_league?: boolean
          last_prompted_at?: string | null
          league_status?: string | null
          linked_game_id?: string | null
          lobby_password?: string | null
          match_id?: string | null
          message_id: string
          message_text: string
          mode?: string | null
          modules?: string[] | null
          notify_user_ids?: string[] | null
          player_ids?: string[] | null
          season_id?: number | null
          season_num?: number | null
          started_at?: string | null
          status?: string
          unreported_thread_id?: string | null
          web_host_id?: string | null
          web_player_ids?: string[] | null
          web_player_names?: string[] | null
        }
        Update: {
          auto_start_at?: string | null
          board_type?: string | null
          channel_id?: string
          created_at?: string
          discord_usernames?: string[] | null
          expansions?: string[] | null
          expected_player_keys?: string[] | null
          expires_at?: string | null
          guest_players?: string[] | null
          guild_id?: string
          host_id?: string
          id?: number
          is_league?: boolean
          last_prompted_at?: string | null
          league_status?: string | null
          linked_game_id?: string | null
          lobby_password?: string | null
          match_id?: string | null
          message_id?: string
          message_text?: string
          mode?: string | null
          modules?: string[] | null
          notify_user_ids?: string[] | null
          player_ids?: string[] | null
          season_id?: number | null
          season_num?: number | null
          started_at?: string | null
          status?: string
          unreported_thread_id?: string | null
          web_host_id?: string | null
          web_player_ids?: string[] | null
          web_player_names?: string[] | null
        }
        Relationships: []
      }
      discord_guild_members: {
        Row: {
          discord_user_id: string
          discord_username: string
          display_name: string
          global_name: string | null
          has_league_lfg_role: boolean | null
          has_verified_map: boolean | null
          joined_at: string | null
          similarity_score: number | null
          suggested_player_key: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          discord_user_id: string
          discord_username: string
          display_name: string
          global_name?: string | null
          has_league_lfg_role?: boolean | null
          has_verified_map?: boolean | null
          joined_at?: string | null
          similarity_score?: number | null
          suggested_player_key?: string | null
          updated_at?: string | null
        }
        Update: {
          discord_user_id?: string
          discord_username?: string
          display_name?: string
          global_name?: string | null
          has_league_lfg_role?: boolean | null
          has_verified_map?: boolean | null
          joined_at?: string | null
          similarity_score?: number | null
          suggested_player_key?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      donations: {
        Row: {
          amount: number
          created_at: string
          currency: string
          developer_pct: number
          donated_at: string
          donor_name: string
          donor_note: string | null
          hide_amount: boolean
          hide_name: boolean
          id: string
          maintenance_pct: number
          payment_method: string
          player_key: string | null
          season_id: number | null
          status: string
          tournament_pct: number
          updated_at: string
          user_id: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          developer_pct?: number
          donated_at?: string
          donor_name: string
          donor_note?: string | null
          hide_amount?: boolean
          hide_name?: boolean
          id?: string
          maintenance_pct?: number
          payment_method?: string
          player_key?: string | null
          season_id?: number | null
          status?: string
          tournament_pct?: number
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          developer_pct?: number
          donated_at?: string
          donor_name?: string
          donor_note?: string | null
          hide_amount?: boolean
          hide_name?: boolean
          id?: string
          maintenance_pct?: number
          payment_method?: string
          player_key?: string | null
          season_id?: number | null
          status?: string
          tournament_pct?: number
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "donations_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "sp_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          campaign: string
          created_at: string
          error: string | null
          html: string
          id: string
          sent_at: string | null
          status: string
          subject: string
          text_body: string | null
          to_email: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign: string
          created_at?: string
          error?: string | null
          html: string
          id?: string
          sent_at?: string | null
          status?: string
          subject: string
          text_body?: string | null
          to_email: string
          user_id?: string | null
        }
        Update: {
          campaign?: string
          created_at?: string
          error?: string | null
          html?: string
          id?: string
          sent_at?: string | null
          status?: string
          subject?: string
          text_body?: string | null
          to_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          created_at: string
          html_template: string
          id: string
          preview_text_template: string | null
          subject_template: string
          text_template: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html_template?: string
          id: string
          preview_text_template?: string | null
          subject_template?: string
          text_template?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          html_template?: string
          id?: string
          preview_text_template?: string | null
          subject_template?: string
          text_template?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      game_results: {
        Row: {
          bene_gesserit_alliance: boolean | null
          bene_gesserit_level: number | null
          combat_strength: number | null
          created_at: string
          elo_delta: number
          elo_delta_overall: number
          emperor_alliance: boolean | null
          emperor_level: number | null
          fremen_alliance: boolean | null
          fremen_level: number | null
          game_id: string
          garrison_troops: number | null
          has_first_player: boolean | null
          has_high_council: boolean | null
          has_swordmaster: boolean | null
          id: string
          is_leaver: boolean | null
          leader_name: string | null
          placement: number
          player_color: string | null
          player_name: string
          player_slot: number | null
          points: number
          solaris: number | null
          spacing_guild_alliance: boolean | null
          spacing_guild_level: number | null
          spice: number | null
          turn_order: number | null
          water: number | null
        }
        ComputedFields: never
        Insert: {
          bene_gesserit_alliance?: boolean | null
          bene_gesserit_level?: number | null
          combat_strength?: number | null
          created_at?: string
          elo_delta?: number
          elo_delta_overall?: number
          emperor_alliance?: boolean | null
          emperor_level?: number | null
          fremen_alliance?: boolean | null
          fremen_level?: number | null
          game_id: string
          garrison_troops?: number | null
          has_first_player?: boolean | null
          has_high_council?: boolean | null
          has_swordmaster?: boolean | null
          id?: string
          is_leaver?: boolean | null
          leader_name?: string | null
          placement: number
          player_color?: string | null
          player_name: string
          player_slot?: number | null
          points?: number
          solaris?: number | null
          spacing_guild_alliance?: boolean | null
          spacing_guild_level?: number | null
          spice?: number | null
          turn_order?: number | null
          water?: number | null
        }
        Update: {
          bene_gesserit_alliance?: boolean | null
          bene_gesserit_level?: number | null
          combat_strength?: number | null
          created_at?: string
          elo_delta?: number
          elo_delta_overall?: number
          emperor_alliance?: boolean | null
          emperor_level?: number | null
          fremen_alliance?: boolean | null
          fremen_level?: number | null
          game_id?: string
          garrison_troops?: number | null
          has_first_player?: boolean | null
          has_high_council?: boolean | null
          has_swordmaster?: boolean | null
          id?: string
          is_leaver?: boolean | null
          leader_name?: string | null
          placement?: number
          player_color?: string | null
          player_name?: string
          player_slot?: number | null
          points?: number
          solaris?: number | null
          spacing_guild_alliance?: boolean | null
          spacing_guild_level?: number | null
          spice?: number | null
          turn_order?: number | null
          water?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "game_results_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          ai_scan_discord_message_id: string | null
          ai_scan_status: string | null
          ai_scan_summary: string | null
          announced_to_discord: boolean | null
          board_version: string | null
          conflict_title: string | null
          created_at: string
          created_by: string | null
          end_round: number | null
          game_version: Database["public"]["Enums"]["game_version"]
          has_base_leaders: boolean
          has_epic_mode: boolean
          has_immortality: boolean
          has_rise_of_ix: boolean
          id: string
          image_url: string | null
          is_league: boolean
          play_mode: string | null
          public_match_id: string | null
          source: string
          tournament_num: number | null
          youtube_url: string | null
          youtube_vod_discord_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_scan_discord_message_id?: string | null
          ai_scan_status?: string | null
          ai_scan_summary?: string | null
          announced_to_discord?: boolean | null
          board_version?: string | null
          conflict_title?: string | null
          created_at?: string
          created_by?: string | null
          end_round?: number | null
          game_version: Database["public"]["Enums"]["game_version"]
          has_base_leaders?: boolean
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          id?: string
          image_url?: string | null
          is_league?: boolean
          play_mode?: string | null
          public_match_id?: string | null
          source?: string
          tournament_num?: number | null
          youtube_url?: string | null
          youtube_vod_discord_message_id?: string | null
        }
        Update: {
          ai_scan_discord_message_id?: string | null
          ai_scan_status?: string | null
          ai_scan_summary?: string | null
          announced_to_discord?: boolean | null
          board_version?: string | null
          conflict_title?: string | null
          created_at?: string
          created_by?: string | null
          end_round?: number | null
          game_version?: Database["public"]["Enums"]["game_version"]
          has_base_leaders?: boolean
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          id?: string
          image_url?: string | null
          is_league?: boolean
          play_mode?: string | null
          public_match_id?: string | null
          source?: string
          tournament_num?: number | null
          youtube_url?: string | null
          youtube_vod_discord_message_id?: string | null
        }
        Relationships: []
      }
      league_match_rating_deltas: {
        Row: {
          created_at: string
          elo_delta: number
          game_id: string
          player_key: string
          rank_after: number | null
          rank_before: number | null
          season: number
          updated_at: string
          won: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          elo_delta: number
          game_id: string
          player_key: string
          rank_after?: number | null
          rank_before?: number | null
          season: number
          updated_at?: string
          won?: boolean
        }
        Update: {
          created_at?: string
          elo_delta?: number
          game_id?: string
          player_key?: string
          rank_after?: number | null
          rank_before?: number | null
          season?: number
          updated_at?: string
          won?: boolean
        }
        Relationships: []
      }
      league_presets: {
        Row: {
          board_type: string
          created_at: string | null
          end_date: string
          expansions: string[] | null
          id: number
          mode: string | null
          modules: string[]
          name: string
          start_date: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          board_type: string
          created_at?: string | null
          end_date: string
          expansions?: string[] | null
          id?: number
          mode?: string | null
          modules?: string[]
          name: string
          start_date: string
          url?: string | null
        }
        Update: {
          board_type?: string
          created_at?: string | null
          end_date?: string
          expansions?: string[] | null
          id?: number
          mode?: string | null
          modules?: string[]
          name?: string
          start_date?: string
          url?: string | null
        }
        Relationships: []
      }
      league_void_proposals: {
        Row: {
          created_at: string
          game_id: string
          id: string
          lobby_id: number
          proposed_by_name: string
          reason: string
          report_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          lobby_id: number
          proposed_by_name: string
          reason: string
          report_id: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          lobby_id?: number
          proposed_by_name?: string
          reason?: string
          report_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_void_proposals_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: true
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_void_proposals_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: true
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_void_proposals_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "match_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      league_void_votes: {
        Row: {
          created_at: string
          id: string
          player_key: string
          player_name: string
          proposal_id: string
          updated_at: string
          user_id: string
          vote: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          player_key: string
          player_name: string
          proposal_id: string
          updated_at?: string
          user_id: string
          vote: string
        }
        Update: {
          created_at?: string
          id?: string
          player_key?: string
          player_name?: string
          proposal_id?: string
          updated_at?: string
          user_id?: string
          vote?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_void_votes_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "league_void_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_alert_deliveries: {
        Row: {
          body: string
          browser_received_at: string | null
          created_at: string
          email_due_at: string
          email_sent_at: string | null
          event_key: string
          expires_at: string
          id: string
          kind: string
          lobby_id: number
          state: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          browser_received_at?: string | null
          created_at?: string
          email_due_at?: string
          email_sent_at?: string | null
          event_key: string
          expires_at?: string
          id?: string
          kind: string
          lobby_id: number
          state?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          browser_received_at?: string | null
          created_at?: string
          email_due_at?: string
          email_sent_at?: string | null
          event_key?: string
          expires_at?: string
          id?: string
          kind?: string
          lobby_id?: number
          state?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lfg_alert_deliveries_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_alert_preferences: {
        Row: {
          browser_enabled: boolean
          created_at: string
          discord_openings: boolean
          email_until: string | null
          event_kinds: string[]
          lobby_scope: string
          sound_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser_enabled?: boolean
          created_at?: string
          discord_openings?: boolean
          email_until?: string | null
          event_kinds?: string[]
          lobby_scope?: string
          sound_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          browser_enabled?: boolean
          created_at?: string
          discord_openings?: boolean
          email_until?: string | null
          event_kinds?: string[]
          lobby_scope?: string
          sound_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lfg_lobby_events: {
        Row: {
          actor_name: string | null
          created_at: string
          detail: string
          id: string
          kind: string
          lobby_id: number
        }
        ComputedFields: never
        Insert: {
          actor_name?: string | null
          created_at?: string
          detail: string
          id?: string
          kind: string
          lobby_id: number
        }
        Update: {
          actor_name?: string | null
          created_at?: string
          detail?: string
          id?: string
          kind?: string
          lobby_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "lfg_lobby_events_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_overdue_reports: {
        Row: {
          action: string
          created_at: string
          id: string
          image_path: string | null
          leader_name: string | null
          lobby_id: number
          on_behalf: boolean
          placement: number | null
          player_name: string
          points: number | null
          submitted_by: string | null
          submitted_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          image_path?: string | null
          leader_name?: string | null
          lobby_id: number
          on_behalf?: boolean
          placement?: number | null
          player_name: string
          points?: number | null
          submitted_by?: string | null
          submitted_by_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          image_path?: string | null
          leader_name?: string | null
          lobby_id?: number
          on_behalf?: boolean
          placement?: number | null
          player_name?: string
          points?: number | null
          submitted_by?: string | null
          submitted_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lfg_overdue_reports_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_result_reviews: {
        Row: {
          created_at: string
          game_id: string | null
          id: string
          lobby_id: number
          players: NonNullable<Json>
          public_match_id: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          submitted_by: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id?: string | null
          id?: string
          lobby_id: number
          players?: NonNullable<Json>
          public_match_id?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status: string
          submitted_by: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          game_id?: string | null
          id?: string
          lobby_id?: number
          players?: NonNullable<Json>
          public_match_id?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          submitted_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lfg_result_reviews_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lfg_result_reviews_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_three_player_votes: {
        Row: {
          approvals: string[]
          created_at: string
          lobby_id: number
          requested_at: string
          roster: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approvals?: string[]
          created_at?: string
          lobby_id: number
          requested_at?: string
          roster: string[]
          updated_at?: string
        }
        Update: {
          approvals?: string[]
          created_at?: string
          lobby_id?: number
          requested_at?: string
          roster?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lfg_three_player_votes_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: true
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      lobby_quick_chats: {
        Row: {
          created_at: string | null
          id: string
          lobby_id: number | null
          message_code: string
          sender_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          lobby_id?: number | null
          message_code: string
          sender_name: string
        }
        Update: {
          created_at?: string | null
          id?: string
          lobby_id?: number | null
          message_code?: string
          sender_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "lobby_quick_chats_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_audit_log: {
        Row: {
          action: string
          actor_name: string | null
          actor_user_id: string | null
          changes: NonNullable<Json>
          created_at: string
          entity: string
          entity_label: string | null
          game_id: string
          id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name?: string | null
          actor_user_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity: string
          entity_label?: string | null
          game_id: string
          id?: string
          source: string
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_user_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          entity?: string
          entity_label?: string | null
          game_id?: string
          id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_audit_log_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      match_reports: {
        Row: {
          announced_to_discord: boolean
          created_at: string
          discord_thread_id: string | null
          game_id: string | null
          id: number
          lobby_id: number | null
          public_match_id: string | null
          reason: string
          reporter_discord_id: string | null
          reporter_name: string | null
          reporter_user_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          announced_to_discord?: boolean
          created_at?: string
          discord_thread_id?: string | null
          game_id?: string | null
          id?: number
          lobby_id?: number | null
          public_match_id?: string | null
          reason: string
          reporter_discord_id?: string | null
          reporter_name?: string | null
          reporter_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          announced_to_discord?: boolean
          created_at?: string
          discord_thread_id?: string | null
          game_id?: string | null
          id?: number
          lobby_id?: number | null
          public_match_id?: string | null
          reason?: string
          reporter_discord_id?: string | null
          reporter_name?: string | null
          reporter_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_reports_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_reports_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "active_async_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matchmaking_queue: {
        Row: {
          discord_user_id: string | null
          display_name: string | null
          duration_minutes: number
          expires_at: string | null
          id: string
          joined_at: string | null
          mode: string
          player_key: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          discord_user_id?: string | null
          display_name?: string | null
          duration_minutes?: number
          expires_at?: string | null
          id?: string
          joined_at?: string | null
          mode: string
          player_key?: string | null
          user_id?: string | null
        }
        Update: {
          discord_user_id?: string | null
          display_name?: string | null
          duration_minutes?: number
          expires_at?: string | null
          id?: string
          joined_at?: string | null
          mode?: string
          player_key?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      news_posts: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          cta_label: string | null
          cta_url: string | null
          headline: string
          id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_url?: string | null
          headline: string
          id?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_url?: string | null
          headline?: string
          id?: string
        }
        Relationships: []
      }
      past_tournament_results: {
        Row: {
          board_version: string
          created_at: string
          filename: string | null
          has_epic_mode: boolean
          has_immortality: boolean
          has_rise_of_ix: boolean
          id: string
          leader_name: string | null
          placement: number
          player_name: string
          points: number
          round_type: string
          table_identifier: string
          tournament_num: number
        }
        ComputedFields: never
        Insert: {
          board_version?: string
          created_at?: string
          filename?: string | null
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          id?: string
          leader_name?: string | null
          placement: number
          player_name: string
          points?: number
          round_type: string
          table_identifier: string
          tournament_num: number
        }
        Update: {
          board_version?: string
          created_at?: string
          filename?: string | null
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          id?: string
          leader_name?: string | null
          placement?: number
          player_name?: string
          points?: number
          round_type?: string
          table_identifier?: string
          tournament_num?: number
        }
        Relationships: []
      }
      player_discord_map: {
        Row: {
          claimed_by: string | null
          created_at: string
          discord_user_id: string | null
          discord_username: string | null
          display_name: string | null
          has_league_lfg_role: boolean | null
          id: number
          player_key: string | null
          source: string
          sp_alerts_opt_out: boolean | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          created_at?: string
          discord_user_id?: string | null
          discord_username?: string | null
          display_name?: string | null
          has_league_lfg_role?: boolean | null
          id?: number
          player_key?: string | null
          source?: string
          sp_alerts_opt_out?: boolean | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          claimed_by?: string | null
          created_at?: string
          discord_user_id?: string | null
          discord_username?: string | null
          display_name?: string | null
          has_league_lfg_role?: boolean | null
          id?: number
          player_key?: string | null
          source?: string
          sp_alerts_opt_out?: boolean | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      player_league_ratings: {
        Row: {
          created_at: string | null
          elo: number
          games_played: number
          id: number
          player_key: string
          season: number
          updated_at: string | null
          wins: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          elo?: number
          games_played?: number
          id?: number
          player_key: string
          season: number
          updated_at?: string | null
          wins?: number
        }
        Update: {
          created_at?: string | null
          elo?: number
          games_played?: number
          id?: number
          player_key?: string
          season?: number
          updated_at?: string | null
          wins?: number
        }
        Relationships: []
      }
      player_name_aliases: {
        Row: {
          canonical_name: string
          created_at: string
          created_by: string | null
          id: string
          old_name: string
          tournament_num: number | null
        }
        ComputedFields: never
        Insert: {
          canonical_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          old_name: string
          tournament_num?: number | null
        }
        Update: {
          canonical_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          old_name?: string
          tournament_num?: number | null
        }
        Relationships: []
      }
      player_ratings: {
        Row: {
          claimed_by: string | null
          display_name: string
          elo: number
          game_version: Database["public"]["Enums"]["game_version"]
          games_played: number
          id: string
          player_key: string
          top2: number
          total_points: number
          updated_at: string
          wins: number
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          display_name: string
          elo?: number
          game_version: Database["public"]["Enums"]["game_version"]
          games_played?: number
          id?: string
          player_key: string
          top2?: number
          total_points?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          claimed_by?: string | null
          display_name?: string
          elo?: number
          game_version?: Database["public"]["Enums"]["game_version"]
          games_played?: number
          id?: string
          player_key?: string
          top2?: number
          total_points?: number
          updated_at?: string
          wins?: number
        }
        Relationships: []
      }
      player_season_sp: {
        Row: {
          created_at: string
          player_key: string
          season_id: number
          seasonal_sp: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          player_key: string
          season_id: number
          seasonal_sp?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          player_key?: string
          season_id?: number
          seasonal_sp?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_season_sp_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "sp_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      player_sp: {
        Row: {
          claimed_by: string | null
          created_at: string
          display_name: string
          is_claimed: boolean
          lifetime_sp: number
          player_key: string
          season_id: number
          seasonal_sp: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          created_at?: string
          display_name: string
          is_claimed?: boolean
          lifetime_sp?: number
          player_key: string
          season_id?: number
          seasonal_sp?: number
          updated_at?: string
        }
        Update: {
          claimed_by?: string | null
          created_at?: string
          display_name?: string
          is_claimed?: boolean
          lifetime_sp?: number
          player_key?: string
          season_id?: number
          seasonal_sp?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_sp_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "sp_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          availability_baseline: Json | null
          created_at: string
          discord_username: string | null
          game_result_emails_opt_in: boolean
          has_used_reset: boolean
          id: string
          last_sign_in_at: string | null
          last_sp_checkin_at: string | null
          league_only_view: boolean
          lfg_async_emails_opt_in: boolean
          lfg_live_emails_opt_in: boolean
          news_emails_opt_in: boolean
          pending_signup_sp: number
          referral_phase1_paid: boolean
          referral_phase2_paid: boolean
          referred_by_player_key: string | null
          show_all_rating_tracks: boolean
          tournament_emails_opt_in: boolean
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          availability_baseline?: Json | null
          created_at?: string
          discord_username?: string | null
          game_result_emails_opt_in?: boolean
          has_used_reset?: boolean
          id: string
          last_sign_in_at?: string | null
          last_sp_checkin_at?: string | null
          league_only_view?: boolean
          lfg_async_emails_opt_in?: boolean
          lfg_live_emails_opt_in?: boolean
          news_emails_opt_in?: boolean
          pending_signup_sp?: number
          referral_phase1_paid?: boolean
          referral_phase2_paid?: boolean
          referred_by_player_key?: string | null
          show_all_rating_tracks?: boolean
          tournament_emails_opt_in?: boolean
          updated_at?: string
          username?: string | null
        }
        Update: {
          availability_baseline?: Json | null
          created_at?: string
          discord_username?: string | null
          game_result_emails_opt_in?: boolean
          has_used_reset?: boolean
          id?: string
          last_sign_in_at?: string | null
          last_sp_checkin_at?: string | null
          league_only_view?: boolean
          lfg_async_emails_opt_in?: boolean
          lfg_live_emails_opt_in?: boolean
          news_emails_opt_in?: boolean
          pending_signup_sp?: number
          referral_phase1_paid?: boolean
          referral_phase2_paid?: boolean
          referred_by_player_key?: string | null
          show_all_rating_tracks?: boolean
          tournament_emails_opt_in?: boolean
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      recruiter_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          edition_id: string
          player_key: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          edition_id: string
          player_key: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          edition_id?: string
          player_key?: string
          reason?: string | null
        }
        Relationships: []
      }
      sandbox_game_results: {
        Row: {
          created_at: string | null
          elo_delta: number | null
          elo_delta_overall: number | null
          game_id: string
          id: string | null
          leader_name: string | null
          placement: number | null
          player_name: string
          points: number | null
          vp_overall_delta: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          elo_delta?: number | null
          elo_delta_overall?: number | null
          game_id: string
          id?: string | null
          leader_name?: string | null
          placement?: number | null
          player_name: string
          points?: number | null
          vp_overall_delta?: number | null
        }
        Update: {
          created_at?: string | null
          elo_delta?: number | null
          elo_delta_overall?: number | null
          game_id?: string
          id?: string | null
          leader_name?: string | null
          placement?: number | null
          player_name?: string
          points?: number | null
          vp_overall_delta?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sandbox_game_results_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "sandbox_games"
            referencedColumns: ["id"]
          },
        ]
      }
      sandbox_games: {
        Row: {
          announced_to_discord: boolean | null
          board_version: string | null
          created_at: string | null
          created_by: string | null
          game_version: Database["public"]["Enums"]["game_version"] | null
          has_base_leaders: boolean | null
          has_epic_mode: boolean | null
          has_immortality: boolean | null
          has_rise_of_ix: boolean | null
          id: string
          image_url: string | null
          public_match_id: string | null
          source: string | null
          tournament_num: number | null
        }
        ComputedFields: never
        Insert: {
          announced_to_discord?: boolean | null
          board_version?: string | null
          created_at?: string | null
          created_by?: string | null
          game_version?: Database["public"]["Enums"]["game_version"] | null
          has_base_leaders?: boolean | null
          has_epic_mode?: boolean | null
          has_immortality?: boolean | null
          has_rise_of_ix?: boolean | null
          id?: string
          image_url?: string | null
          public_match_id?: string | null
          source?: string | null
          tournament_num?: number | null
        }
        Update: {
          announced_to_discord?: boolean | null
          board_version?: string | null
          created_at?: string | null
          created_by?: string | null
          game_version?: Database["public"]["Enums"]["game_version"] | null
          has_base_leaders?: boolean | null
          has_epic_mode?: boolean | null
          has_immortality?: boolean | null
          has_rise_of_ix?: boolean | null
          id?: string
          image_url?: string | null
          public_match_id?: string | null
          source?: string | null
          tournament_num?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sandbox_games_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      sandbox_player_ratings: {
        Row: {
          claimed_by: string | null
          display_name: string | null
          elo: number | null
          game_version: Database["public"]["Enums"]["game_version"]
          games_played: number | null
          id: string | null
          overall_vp_elo: number | null
          player_key: string
          top2: number | null
          total_points: number | null
          updated_at: string | null
          wins: number | null
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          display_name?: string | null
          elo?: number | null
          game_version: Database["public"]["Enums"]["game_version"]
          games_played?: number | null
          id?: string | null
          overall_vp_elo?: number | null
          player_key: string
          top2?: number | null
          total_points?: number | null
          updated_at?: string | null
          wins?: number | null
        }
        Update: {
          claimed_by?: string | null
          display_name?: string | null
          elo?: number | null
          game_version?: Database["public"]["Enums"]["game_version"]
          games_played?: number | null
          id?: string | null
          overall_vp_elo?: number | null
          player_key?: string
          top2?: number | null
          total_points?: number | null
          updated_at?: string | null
          wins?: number | null
        }
        Relationships: []
      }
      shared_player_names: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string
          id: string
          name_key: string
          note: string | null
          player_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name: string
          id?: string
          name_key: string
          note?: string | null
          player_key: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          id?: string
          name_key?: string
          note?: string | null
          player_key?: string
        }
        Relationships: []
      }
      sp_events: {
        Row: {
          action_type: string
          amount: number
          announced_to_discord: boolean | null
          created_at: string
          id: string
          is_legacy: boolean
          metadata: Json | null
          player_key: string
          ref_game_id: string | null
          ref_tournament_num: number | null
          season_id: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          amount: number
          announced_to_discord?: boolean | null
          created_at?: string
          id?: string
          is_legacy?: boolean
          metadata?: Json | null
          player_key: string
          ref_game_id?: string | null
          ref_tournament_num?: number | null
          season_id?: number | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          amount?: number
          announced_to_discord?: boolean | null
          created_at?: string
          id?: string
          is_legacy?: boolean
          metadata?: Json | null
          player_key?: string
          ref_game_id?: string | null
          ref_tournament_num?: number | null
          season_id?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sp_events_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "sp_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      sp_seasons: {
        Row: {
          created_at: string
          ends_at: string
          id: number
          name: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id: number
          name: string
          starts_at: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: number
          name?: string
          starts_at?: string
        }
        Relationships: []
      }
      survey_categories: {
        Row: {
          created_at: string
          description: string
          icon: string
          id: string
          intro: string
          is_active: boolean
          slug: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          icon?: string
          id?: string
          intro?: string
          is_active?: boolean
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          icon?: string
          id?: string
          intro?: string
          is_active?: boolean
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      survey_questions: {
        Row: {
          category_id: string
          created_at: string
          help_text: string
          id: string
          is_active: boolean
          is_required: boolean
          options: NonNullable<Json>
          prompt: string
          question_type: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: NonNullable<Json>
          prompt: string
          question_type?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: NonNullable<Json>
          prompt?: string
          question_type?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_questions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "survey_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_responses: {
        Row: {
          answers: NonNullable<Json>
          category_id: string
          created_at: string
          id: string
          player_key: string | null
          session_token: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          category_id: string
          created_at?: string
          id?: string
          player_key?: string | null
          session_token?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          category_id?: string
          created_at?: string
          id?: string
          player_key?: string | null
          session_token?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_responses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "survey_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_checkins: {
        Row: {
          channel_id: string
          closed_at: string | null
          created_at: string
          deleted_at: string | null
          expires_at: string
          guild_id: string
          id: string
          message_id: string
          notified_user_ids: string[]
          remove_after_24h: boolean
          tournament_num: number
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          expires_at: string
          guild_id: string
          id?: string
          message_id: string
          notified_user_ids?: string[]
          remove_after_24h?: boolean
          tournament_num: number
        }
        Update: {
          channel_id?: string
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          expires_at?: string
          guild_id?: string
          id?: string
          message_id?: string
          notified_user_ids?: string[]
          remove_after_24h?: boolean
          tournament_num?: number
        }
        Relationships: []
      }
      tournament_match_schedules: {
        Row: {
          confirmed_slot: string | null
          confirmed_time_text: string | null
          confirmed_timestamp: string | null
          created_at: string | null
          id: string
          match_code: string
          message_id: string
          mode: string
          player_discord_ids: string[]
          player_names: string[]
          reminders_sent: string[] | null
          round_type: string
          status: string
          suggested_slots: NonNullable<Json>
          table_identifier: string
          thread_id: string
          tournament_num: number
          updated_at: string | null
          votes: NonNullable<Json>
          votes_count: number
        }
        ComputedFields: never
        Insert: {
          confirmed_slot?: string | null
          confirmed_time_text?: string | null
          confirmed_timestamp?: string | null
          created_at?: string | null
          id?: string
          match_code: string
          message_id: string
          mode?: string
          player_discord_ids?: string[]
          player_names?: string[]
          reminders_sent?: string[] | null
          round_type: string
          status?: string
          suggested_slots?: NonNullable<Json>
          table_identifier: string
          thread_id: string
          tournament_num: number
          updated_at?: string | null
          votes?: NonNullable<Json>
          votes_count?: number
        }
        Update: {
          confirmed_slot?: string | null
          confirmed_time_text?: string | null
          confirmed_timestamp?: string | null
          created_at?: string | null
          id?: string
          match_code?: string
          message_id?: string
          mode?: string
          player_discord_ids?: string[]
          player_names?: string[]
          reminders_sent?: string[] | null
          round_type?: string
          status?: string
          suggested_slots?: NonNullable<Json>
          table_identifier?: string
          thread_id?: string
          tournament_num?: number
          updated_at?: string | null
          votes?: NonNullable<Json>
          votes_count?: number
        }
        Relationships: []
      }
      tournament_matches: {
        Row: {
          created_at: string
          discord_username: string | null
          id: string
          is_backup: boolean
          leader_name: string | null
          placement: number | null
          player_availability: Json | null
          player_compatibility_score: number | null
          player_name: string
          points: number | null
          round_type: string
          table_identifier: string
          table_score: number | null
          tournament_num: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discord_username?: string | null
          id?: string
          is_backup?: boolean
          leader_name?: string | null
          placement?: number | null
          player_availability?: Json | null
          player_compatibility_score?: number | null
          player_name: string
          points?: number | null
          round_type: string
          table_identifier: string
          table_score?: number | null
          tournament_num: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discord_username?: string | null
          id?: string
          is_backup?: boolean
          leader_name?: string | null
          placement?: number | null
          player_availability?: Json | null
          player_compatibility_score?: number | null
          player_name?: string
          points?: number | null
          round_type?: string
          table_identifier?: string
          table_score?: number | null
          tournament_num?: number
          updated_at?: string
        }
        Relationships: []
      }
      tournament_pending_matches: {
        Row: {
          created_at: string
          detected_players: NonNullable<Json>
          game_id: string | null
          id: string
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          round_type: string | null
          status: string
          submitted_by: string | null
          table_identifier: string | null
          tournament_num: number
          unmatched: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detected_players?: NonNullable<Json>
          game_id?: string | null
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          round_type?: string | null
          status?: string
          submitted_by?: string | null
          table_identifier?: string | null
          tournament_num: number
          unmatched?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          detected_players?: NonNullable<Json>
          game_id?: string | null
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          round_type?: string | null
          status?: string
          submitted_by?: string | null
          table_identifier?: string | null
          tournament_num?: number
          unmatched?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "tournament_pending_matches_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_registrations: {
        Row: {
          active_on_discord: boolean
          availability: NonNullable<Json>
          check_in_method: string | null
          checked_in_at: string | null
          consents: NonNullable<Json>
          created_at: string
          direwolf_name: string
          discord_username: string
          email: string | null
          has_checked_in: boolean | null
          id: string
          owns_expansions: boolean
          timezone: string | null
          tournament_num: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active_on_discord?: boolean
          availability?: NonNullable<Json>
          check_in_method?: string | null
          checked_in_at?: string | null
          consents?: NonNullable<Json>
          created_at?: string
          direwolf_name: string
          discord_username: string
          email?: string | null
          has_checked_in?: boolean | null
          id?: string
          owns_expansions?: boolean
          timezone?: string | null
          tournament_num: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active_on_discord?: boolean
          availability?: NonNullable<Json>
          check_in_method?: string | null
          checked_in_at?: string | null
          consents?: NonNullable<Json>
          created_at?: string
          direwolf_name?: string
          discord_username?: string
          email?: string | null
          has_checked_in?: boolean | null
          id?: string
          owns_expansions?: boolean
          timezone?: string | null
          tournament_num?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      tournament_table_screenshots: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          image_url: string
          round_type: string
          table_identifier: string
          tournament_num: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url: string
          round_type: string
          table_identifier: string
          tournament_num: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string
          round_type?: string
          table_identifier?: string
          tournament_num?: number
        }
        Relationships: []
      }
      tournaments: {
        Row: {
          board_version: string
          checkboxes: NonNullable<Json>
          checkin_start_at: string | null
          created_at: string
          direct_to_grand_final: number | null
          end_date: string
          format_image_url: string | null
          format_tbd: boolean
          grand_final_spots: number | null
          has_base_leaders: boolean
          has_epic_mode: boolean
          has_immortality: boolean
          has_rise_of_ix: boolean
          hide_tournament_number: boolean
          info_text: string | null
          info_title: string | null
          league_season_id: number | null
          min_league_games: number
          name: string
          play_mode: string
          prizes_summary: string | null
          prizes_text: string | null
          registration_open: boolean
          required_availability_pct: number
          required_weekly_pct: number
          semifinal_seeding: string
          semifinal_tables: number | null
          start_date: string
          to_semifinal: number | null
          total_players: number | null
          tournament_num: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board_version?: string
          checkboxes?: NonNullable<Json>
          checkin_start_at?: string | null
          created_at?: string
          direct_to_grand_final?: number | null
          end_date: string
          format_image_url?: string | null
          format_tbd?: boolean
          grand_final_spots?: number | null
          has_base_leaders?: boolean
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          hide_tournament_number?: boolean
          info_text?: string | null
          info_title?: string | null
          league_season_id?: number | null
          min_league_games?: number
          name: string
          play_mode?: string
          prizes_summary?: string | null
          prizes_text?: string | null
          registration_open?: boolean
          required_availability_pct?: number
          required_weekly_pct?: number
          semifinal_seeding?: string
          semifinal_tables?: number | null
          start_date: string
          to_semifinal?: number | null
          total_players?: number | null
          tournament_num: number
          updated_at?: string
        }
        Update: {
          board_version?: string
          checkboxes?: NonNullable<Json>
          checkin_start_at?: string | null
          created_at?: string
          direct_to_grand_final?: number | null
          end_date?: string
          format_image_url?: string | null
          format_tbd?: boolean
          grand_final_spots?: number | null
          has_base_leaders?: boolean
          has_epic_mode?: boolean
          has_immortality?: boolean
          has_rise_of_ix?: boolean
          hide_tournament_number?: boolean
          info_text?: string | null
          info_title?: string | null
          league_season_id?: number | null
          min_league_games?: number
          name?: string
          play_mode?: string
          prizes_summary?: string | null
          prizes_text?: string | null
          registration_open?: boolean
          required_availability_pct?: number
          required_weekly_pct?: number
          semifinal_seeding?: string
          semifinal_tables?: number | null
          start_date?: string
          to_semifinal?: number | null
          total_players?: number | null
          tournament_num?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_league_season_id_fkey"
            columns: ["league_season_id"]
            isOneToOne: false
            referencedRelation: "sp_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dismissed_notifications: {
        Row: {
          dismissed_at: string | null
          id: string
          notification_type: string
          reference_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string | null
          id?: string
          notification_type: string
          reference_id?: string | null
          user_id: string
        }
        Update: {
          dismissed_at?: string | null
          id?: string
          notification_type?: string
          reference_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_presence: {
        Row: {
          last_seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          user_id?: string
        }
        Relationships: []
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_merge_blocker: {
        Args: { p_close: string; p_keep: string }
        Returns: string
      }
      admin_consolidate_player_records: {
        Args: {
          p_actor: string
          p_confirm_same_person: boolean
          p_source: string
          p_target: string
        }
        Returns: Json
      }
      admin_link_lobby_match:
        | { Args: { p_lobby_id: number; p_match_code: string }; Returns: Json }
        | {
            Args: { p_actor: string; p_lobby_id: number; p_match_code: string }
            Returns: Json
          }
      admin_list_user_roles: { Args: { p_user_id: string }; Returns: string[] }
      admin_promote_lobby_league: {
        Args: { p_actor: string; p_lobby_id: number }
        Returns: Json
      }
      admin_recalculate_match_ratings: {
        Args: { p_actor: string; p_game_id: string }
        Returns: Json
      }
      admin_rename_match_player: {
        Args: {
          p_actor: string
          p_game_id: string
          p_new_name: string
          p_old_name: string
          p_save_alias: boolean
        }
        Returns: Json
      }
      admin_rename_match_player_move: {
        Args: {
          p_actor: string
          p_game_id: string
          p_new_name: string
          p_old_name: string
          p_save_alias: boolean
        }
        Returns: Json
      }
      admin_rename_tournament_player: {
        Args: {
          p_new_name: string
          p_old_name: string
          p_tournament_num: number
          p_update_account?: boolean
          p_update_registration?: boolean
        }
        Returns: Json
      }
      admin_revert_match_and_sp:
        | {
            Args: {
              p_confirmed?: boolean
              p_delete_result?: boolean
              p_game_id?: string
              p_lobby_id?: number
            }
            Returns: Json
          }
        | {
            Args: {
              p_actor?: string
              p_confirmed?: boolean
              p_delete_result?: boolean
              p_game_id?: string
              p_lobby_id?: number
            }
            Returns: Json
          }
      admin_set_table_roster: {
        Args: {
          p_players: Json
          p_round_type: string
          p_table_identifier: string
          p_tournament_num: number
        }
        Returns: Json
      }
      admin_set_user_role: {
        Args: { p_enabled: boolean; p_role: string; p_user_id: string }
        Returns: Json
      }
      admin_unlink_lobby: {
        Args: { p_actor: string; p_lobby_id: number; p_mode: string }
        Returns: Json
      }
      apply_league_match_ratings: {
        Args: { p_game_id: string; p_results: Json; p_season: number }
        Returns: Json
      }
      approve_pending_tournament_match: {
        Args: {
          p_id: string
          p_match_code?: string
          p_name_fixes?: Json
          p_round?: string
          p_single_game_fixes?: Json
          p_table?: string
        }
        Returns: Json
      }
      archive_tournament: {
        Args: {
          p_board: string
          p_epic: boolean
          p_immo: boolean
          p_ix: boolean
          p_tournament_num: number
        }
        Returns: Json
      }
      build_activity_achievement: {
        Args: {
          p_category: string
          p_count: number
          p_id: string
          p_seasonal: boolean
          p_tag: string
          p_targets: number[]
          p_title: string
          p_unit: string
        }
        Returns: Json
      }
      cast_league_void_vote_for: {
        Args: { p_proposal_id: string; p_uid: string; p_vote: string }
        Returns: Json
      }
      claim_email_outbox_batch: {
        Args: { p_limit?: number }
        Returns: {
          campaign: string
          created_at: string
          error: string | null
          html: string
          id: string
          sent_at: string | null
          status: string
          subject: string
          text_body: string | null
          to_email: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "email_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_player_name: {
        Args: { p_player_key: string; p_reset?: boolean }
        Returns: Json
      }
      delete_game_with_rating_revert: {
        Args: { p_game_id: string }
        Returns: Json
      }
      dismiss_user_notification: {
        Args: { p_notification_type: string; p_reference_id?: string }
        Returns: undefined
      }
      get_achievement_detail: {
        Args: { p_id: string; p_season_id?: number }
        Returns: Json
      }
      get_achievement_points_ledger: {
        Args: { p_season_id?: number }
        Returns: {
          ap: number
          player_key: string
        }[]
      }
      get_achievement_points_summary: {
        Args: { p_season_id?: number }
        Returns: Json
      }
      get_activity_achievements: {
        Args: { p_player_key: string; p_season_id: number }
        Returns: Json
      }
      get_all_storage_files: {
        Args: { bucket_name: string }
        Returns: {
          created_at: string
          file_path: string
        }[]
      }
      get_donation_leaderboard: {
        Args: { p_season_id?: number }
        Returns: {
          amount: number
          amount_hidden: boolean
          amount_usd: number
          currency: string
          developer_pct: number
          display_name: string
          donated_at: string
          donation_id: string
          donor_rank: number
          maintenance_pct: number
          player_key: string
          tournament_pct: number
        }[]
      }
      get_donation_summary: {
        Args: { p_season_id?: number }
        Returns: {
          developer_total: number
          donation_count: number
          maintenance_total: number
          monthly_maintenance: number
          supporter_count: number
          total_amount: number
          tournament_total: number
        }[]
      }
      get_donator_player_keys: {
        Args: { p_player_keys: string[] }
        Returns: string[]
      }
      get_league_star_summary: { Args: { p_season?: number }; Returns: Json }
      get_player_achievements: { Args: { p_player_key: string }; Returns: Json }
      get_player_achievements_season: {
        Args: { p_player_key: string; p_season_id: number }
        Returns: Json
      }
      get_player_favorite_leaders_for_stats: {
        Args: { p_player_key: string }
        Returns: {
          game_version: string
          leader_name: string
          plays: number
          wins: number
        }[]
      }
      get_player_ranks_for_stats: {
        Args: { p_player_key: string }
        Returns: {
          game_version: string
          rank: number
        }[]
      }
      get_player_sp_sources: {
        Args: { p_player_key: string; p_season_id?: number }
        Returns: Json
      }
      get_player_top_opponents_for_stats: {
        Args: { p_player_key: string }
        Returns: {
          game_version: string
          games_played: number
          opponent_name: string
        }[]
      }
      get_recruitment_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          image_upload_count: number
          player_key: string
          prize_rank: number
          referral_jackpot_count: number
          referral_signup_count: number
          total_points: number
          total_qualifying_events: number
          user_id: string
        }[]
      }
      get_recruitment_leaderboard_window: {
        Args: { p_edition_id?: string; p_end: string; p_start: string }
        Returns: {
          image_upload_count: number
          player_key: string
          prize_rank: number
          referral_jackpot_count: number
          referral_signup_count: number
          total_points: number
          total_qualifying_events: number
          user_id: string
        }[]
      }
      get_user_notifications: { Args: { p_user_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_match_staff: { Args: { _uid: string }; Returns: boolean }
      is_shared_player_name: { Args: { p_name: string }; Returns: boolean }
      is_tournament_host: { Args: { _uid: string }; Returns: boolean }
      is_tournament_moderator: { Args: { _uid: string }; Returns: boolean }
      league_void_actor_for: {
        Args: { p_lobby_id: number; p_uid: string }
        Returns: {
          discord_id: string
          player_key: string
          player_name: string
        }[]
      }
      lfg_add_guest: { Args: { p_id: number; p_name: string }; Returns: Json }
      lfg_admin_map_discord: {
        Args: {
          p_discord_user_id: string
          p_discord_username: string
          p_display_name: string
          p_player_key: string
        }
        Returns: Json
      }
      lfg_admin_reopen_lobby: {
        Args: { p_actor: string; p_lobby_id: number }
        Returns: Json
      }
      lfg_admin_substitute_player: {
        Args: {
          p_actor: string
          p_lobby_id: number
          p_new_key: string
          p_old_key: string
          p_transfer_sp: boolean
        }
        Returns: Json
      }
      lfg_alert_browser_action: {
        Args: { p_action: string; p_id: string }
        Returns: boolean
      }
      lfg_alert_emit: {
        Args: {
          p_body: string
          p_key: string
          p_kind: string
          p_lobby: number
          p_title: string
        }
        Returns: undefined
      }
      lfg_bot_vote_three: {
        Args: {
          p_agree?: boolean
          p_discord_user_id: string
          p_lobby_id: number
        }
        Returns: Json
      }
      lfg_cancel_sp_plan: {
        Args: { p_actor?: string; p_lobby_id: number; p_mode: string }
        Returns: Json
      }
      lfg_claim_alert_email: { Args: { p_id: string }; Returns: Json }
      lfg_create_lobby:
        | {
            Args: {
              p_board: string
              p_expansions: string[]
              p_expires_minutes: number
              p_mode: string
              p_notes: string
              p_password: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_board: string
              p_expansions: string[]
              p_expires_minutes: number
              p_guest_players?: string[]
              p_is_league?: boolean
              p_mode: string
              p_notes: string
              p_password: string
            }
            Returns: Json
          }
      lfg_discord_alert_preference: {
        Args: { p_enabled?: boolean; p_user: string }
        Returns: Json
      }
      lfg_is_member: {
        Args: {
          p_row: Omit<
            Database["public"]["Tables"]["active_async_matches"]["Row"],
            Database["public"]["Tables"]["active_async_matches"]["ComputedFields"]
          >
          p_uid: string
        }
        Returns: boolean
      }
      lfg_join_seat: { Args: { p_id: number }; Returns: Json }
      lfg_leave_seat: { Args: { p_actor: string; p_id: number }; Returns: Json }
      lfg_link_game: {
        Args: { p_id: number; p_public_match_id: string }
        Returns: Json
      }
      lfg_my_ign: { Args: Record<PropertyKey, never>; Returns: string }
      lfg_played_history: {
        Args: {
          p_mode?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      lfg_record_result_identities: {
        Args: { p_lobby_id: number; p_pairs: Json }
        Returns: Json
      }
      lfg_roster_tokens: {
        Args: {
          p_row: Omit<
            Database["public"]["Tables"]["active_async_matches"]["Row"],
            Database["public"]["Tables"]["active_async_matches"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      lfg_start_game: { Args: { p_id: number }; Returns: Json }
      lfg_update_lobby: {
        Args: {
          p_board: string
          p_expansions: string[]
          p_expires_minutes: number
          p_guest_players?: string[]
          p_id: number
          p_mode: string
          p_notes: string
          p_password: string
          p_remove_discord_ids?: string[]
          p_remove_web_ids?: string[]
        }
        Returns: Json
      }
      lfg_vote_three: {
        Args: { p_agree?: boolean; p_id: number }
        Returns: Json
      }
      mark_async_game_started: {
        Args: {
          p_round_type: string
          p_table_identifier: string
          p_tournament_num: number
        }
        Returns: Json
      }
      match_actor_name: { Args: { _uid: string }; Returns: string }
      merge_user_accounts: {
        Args: {
          p_close: string
          p_closed_email: string
          p_closed_providers: string[]
          p_keep: string
        }
        Returns: Json
      }
      mm_fill_lobby: { Args: { p_id: number }; Returns: number }
      mm_join_queue: {
        Args: { p_duration_minutes: number; p_mode: string }
        Returns: Json
      }
      mm_leave_queue: { Args: { p_mode: string }; Returns: Json }
      my_roles: { Args: Record<PropertyKey, never>; Returns: string[] }
      promote_to_grandfinal: {
        Args: { p_players: string[]; p_tournament_num: number }
        Returns: Json
      }
      promote_to_semifinals: {
        Args: { p_semi1: string[]; p_semi2: string[]; p_tournament_num: number }
        Returns: Json
      }
      promote_to_semifinals_n: {
        Args: { p_tables: Json; p_tournament_num: number }
        Returns: Json
      }
      propose_league_void_for: {
        Args: {
          p_game_id: string
          p_lobby_id: number
          p_reason: string
          p_uid: string
        }
        Returns: Json
      }
      recalculate_league_rank_history: {
        Args: { p_season: number }
        Returns: number
      }
      recalculate_sandbox_overall_vp_elo: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_tournament_guest: { Args: { p: Json }; Returns: Json }
      reject_pending_tournament_match: {
        Args: { p_id: string; p_note?: string }
        Returns: Json
      }
      report_match_for_review: {
        Args: { p_game_id: string; p_reason: string }
        Returns: Json
      }
      revert_league_deltas_for_game: {
        Args: { p_game: string }
        Returns: number
      }
      save_game_with_ratings: {
        Args: {
          p_board_version: string
          p_has_base_leaders: boolean
          p_has_epic_mode: boolean
          p_has_immortality: boolean
          p_has_rise_of_ix: boolean
          p_match_screenshot_url: string
          p_results: Json
          p_tournament_num: number
        }
        Returns: Json
      }
      set_game_play_mode: {
        Args: { p_game_id: string; p_mode: string }
        Returns: undefined
      }
      set_game_youtube_url: {
        Args: { p_game_id: string; p_url: string }
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sp_award: {
        Args: {
          p_action_type: string
          p_amount: number
          p_at: string
          p_metadata?: Json
          p_player_name: string
          p_ref_game_id?: string
          p_ref_tournament_num?: number
        }
        Returns: undefined
      }
      sp_backfill: { Args: Record<PropertyKey, never>; Returns: Json }
      sp_daily_checkin: { Args: Record<PropertyKey, never>; Returns: Json }
      sp_register_referral: { Args: { p_referrer_key: string }; Returns: Json }
      sp_season_for: { Args: { ts: string }; Returns: number }
      submit_donation: {
        Args: {
          p_amount: number
          p_currency: string
          p_developer_pct: number
          p_donor_name: string
          p_donor_note?: string
          p_hide_amount: boolean
          p_hide_name: boolean
          p_maintenance_pct: number
          p_payment_method: string
          p_player_key: string
          p_tournament_pct: number
        }
        Returns: string
      }
      submit_match_report: {
        Args: {
          p_lobby_id?: string
          p_public_match_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      sync_new_game_to_sandbox_by_id: {
        Args: { p_game_id: string }
        Returns: undefined
      }
      touch_last_sign_in: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      touch_presence: { Args: Record<PropertyKey, never>; Returns: undefined }
      tournament_player_availability: {
        Args: { p_player_name: string; p_tournament_num: number }
        Returns: Json
      }
      tournament_roster_registration_availability: {
        Args: { p_player_names: string[]; p_tournament_num: number }
        Returns: {
          availability: Json
          player_name: string
        }[]
      }
      update_match_details:
        | {
            Args: {
              p_board_version: string
              p_conflict_title?: string
              p_end_round: number
              p_game_id: string
              p_has_base_leaders: boolean
              p_has_epic_mode: boolean
              p_has_immortality: boolean
              p_has_rise_of_ix: boolean
              p_players: Json
            }
            Returns: Json
          }
        | {
            Args: {
              p_ai_scan_status?: string
              p_board_version: string
              p_conflict_title?: string
              p_end_round: number
              p_game_id: string
              p_has_base_leaders: boolean
              p_has_epic_mode: boolean
              p_has_immortality: boolean
              p_has_rise_of_ix: boolean
              p_players: Json
            }
            Returns: Json
          }
    }
    Enums: {
      app_role:
        | "admin"
        | "moderator"
        | "user"
        | "lfg_admin"
        | "tournament_host"
        | "tournament_moderator"
        | "match_moderator"
        | "content_creator"
      game_version: "base" | "ix" | "uprising" | "overall"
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
      app_role: [
        "admin",
        "moderator",
        "user",
        "lfg_admin",
        "tournament_host",
        "tournament_moderator",
        "match_moderator",
        "content_creator",
      ],
      game_version: ["base", "ix", "uprising", "overall"],
    },
  },
} as const
