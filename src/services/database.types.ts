
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id": string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "challenge_id": number,"challenger_id": string,"closed_at": string | null,"court_id": number,"created_at": string,"duration_minutes": number,"opponent_id": string,"ranked": boolean,"started_at": string | null,"starts_at": string,"status": string,"require_pending": undefined | null
                  }
                  ComputedFields: "require_pending"
                  Insert: {
                    "challenge_id"?: never,"challenger_id": string,"closed_at"?: string | null,"court_id": number,"created_at"?: string,"duration_minutes": number,"opponent_id": string,"ranked": boolean,"started_at"?: string | null,"starts_at": string,"status"?: string
                  }
                  Update: {
                    "challenge_id"?: never,"challenger_id"?: string,"closed_at"?: string | null,"court_id"?: number,"created_at"?: string,"duration_minutes"?: number,"opponent_id"?: string,"ranked"?: boolean,"started_at"?: string | null,"starts_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_challenger_id_fkey"
      columns: ["challenger_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "challenges_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["court_id"]
    },{
      foreignKeyName: "challenges_opponent_id_fkey"
      columns: ["opponent_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"check_ins": {
                  Row: {
                    "check_in_id": number,"checked_in_at": string,"checked_out_at": string | null,"court_id": number,"expires_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "check_in_id"?: never,"checked_in_at"?: string,"checked_out_at"?: string | null,"court_id": number,"expires_at"?: string,"user_id": string
                  }
                  Update: {
                    "check_in_id"?: never,"checked_in_at"?: string,"checked_out_at"?: string | null,"court_id"?: number,"expires_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_ins_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["court_id"]
    },{
      foreignKeyName: "check_ins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"courts": {
                  Row: {
                    "court_id": number,"created_at": string,"double_rim": boolean | null,"hoop_count": number | null,"indoor": boolean | null,"lit": boolean | null,"location": unknown,"manually_edited": boolean,"name": string,"net": boolean | null,"source": string,"source_ref": string,"status": string,"surface": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id"?: never,"created_at"?: string,"double_rim"?: boolean | null,"hoop_count"?: number | null,"indoor"?: boolean | null,"lit"?: boolean | null,"location": unknown,"manually_edited"?: boolean,"name": string,"net"?: boolean | null,"source": string,"source_ref": string,"status"?: string,"surface"?: string | null
                  }
                  Update: {
                    "court_id"?: never,"created_at"?: string,"double_rim"?: boolean | null,"hoop_count"?: number | null,"indoor"?: boolean | null,"lit"?: boolean | null,"location"?: unknown,"manually_edited"?: boolean,"name"?: string,"net"?: boolean | null,"source"?: string,"source_ref"?: string,"status"?: string,"surface"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"elo_history": {
                  Row: {
                    "created_at": string,"elo_after": number,"elo_before": number,"game_id": number | null,"history_id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"elo_after": number,"elo_before": number,"game_id"?: number | null,"history_id"?: never,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"elo_after"?: number,"elo_before"?: number,"game_id"?: number | null,"history_id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "elo_history_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["game_id"]
    },{
      foreignKeyName: "elo_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"game_players": {
                  Row: {
                    "game_id": number,"side": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "game_id": number,"side": number,"user_id": string
                  }
                  Update: {
                    "game_id"?: number,"side"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_players_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["game_id"]
    },{
      foreignKeyName: "game_players_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"games": {
                  Row: {
                    "challenge_id": number | null,"confirmed_at": string | null,"court_id": number,"created_at": string,"disputed_at": string | null,"game_id": number,"ranked": boolean,"reported_by": string | null,"session_id": number | null,"status": string,"winning_side": number
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id"?: number | null,"confirmed_at"?: string | null,"court_id": number,"created_at"?: string,"disputed_at"?: string | null,"game_id"?: never,"ranked": boolean,"reported_by"?: string | null,"session_id"?: number | null,"status"?: string,"winning_side": number
                  }
                  Update: {
                    "challenge_id"?: number | null,"confirmed_at"?: string | null,"court_id"?: number,"created_at"?: string,"disputed_at"?: string | null,"game_id"?: never,"ranked"?: boolean,"reported_by"?: string | null,"session_id"?: number | null,"status"?: string,"winning_side"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: true
      referencedRelation: "challenges"
      referencedColumns: ["challenge_id"]
    },{
      foreignKeyName: "games_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["court_id"]
    },{
      foreignKeyName: "games_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "games_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["session_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "appeal_count": number,"created_at": string,"elo": number,"height_cm": number | null,"home_court_id": number | null,"onboarded_at": string | null,"open_to_challenges": boolean,"position": string | null,"ranked_banned_until": string | null,"real_name": string | null,"tags": (string)[] | null,"user_id": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appeal_count"?: number,"created_at"?: string,"elo"?: number,"height_cm"?: number | null,"home_court_id"?: number | null,"onboarded_at"?: string | null,"open_to_challenges"?: boolean,"position"?: string | null,"ranked_banned_until"?: string | null,"real_name"?: string | null,"tags"?: (string)[] | null,"user_id": string,"username"?: string | null
                  }
                  Update: {
                    "appeal_count"?: number,"created_at"?: string,"elo"?: number,"height_cm"?: number | null,"home_court_id"?: number | null,"onboarded_at"?: string | null,"open_to_challenges"?: boolean,"position"?: string | null,"ranked_banned_until"?: string | null,"real_name"?: string | null,"tags"?: (string)[] | null,"user_id"?: string,"username"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_home_court_id_fkey"
      columns: ["home_court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["court_id"]
    }
                  ]
                },"rate_limit_hits": {
                  Row: {
                    "bucket": string,"hit_at": string,"hit_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"hit_at"?: string,"hit_id"?: never
                  }
                  Update: {
                    "bucket"?: string,"hit_at"?: string,"hit_id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"reason": string,"report_id": number,"reported_id": string,"reporter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"reason": string,"report_id"?: never,"reported_id": string,"reporter_id": string
                  }
                  Update: {
                    "created_at"?: string,"reason"?: string,"report_id"?: never,"reported_id"?: string,"reporter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reported_id_fkey"
      columns: ["reported_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"session_players": {
                  Row: {
                    "here_deadline": string | null,"joined_at": string,"left_at": string | null,"left_reason": string | null,"missed_here_count": number,"on_court_at": string | null,"queue_position": number | null,"session_id": number,"state": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "here_deadline"?: string | null,"joined_at"?: string,"left_at"?: string | null,"left_reason"?: string | null,"missed_here_count"?: number,"on_court_at"?: string | null,"queue_position"?: number | null,"session_id": number,"state": string,"user_id": string
                  }
                  Update: {
                    "here_deadline"?: string | null,"joined_at"?: string,"left_at"?: string | null,"left_reason"?: string | null,"missed_here_count"?: number,"on_court_at"?: string | null,"queue_position"?: number | null,"session_id"?: number,"state"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_players_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["session_id"]
    },{
      foreignKeyName: "session_players_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"sessions": {
                  Row: {
                    "court_id": number,"ended_at": string | null,"host_id": string | null,"king_id": string | null,"king_streak": number,"last_event_at": string | null,"last_event_kind": string | null,"pending_king_id": string | null,"ranked": boolean,"session_id": number,"session_number": number,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "court_id": number,"ended_at"?: string | null,"host_id"?: string | null,"king_id"?: string | null,"king_streak"?: number,"last_event_at"?: string | null,"last_event_kind"?: string | null,"pending_king_id"?: string | null,"ranked": boolean,"session_id"?: never,"session_number": number,"started_at"?: string
                  }
                  Update: {
                    "court_id"?: number,"ended_at"?: string | null,"host_id"?: string | null,"king_id"?: string | null,"king_streak"?: number,"last_event_at"?: string | null,"last_event_kind"?: string | null,"pending_king_id"?: string | null,"ranked"?: boolean,"session_id"?: never,"session_number"?: number,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sessions_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["court_id"]
    },{
      foreignKeyName: "sessions_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "sessions_king_id_fkey"
      columns: ["king_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_challenge":
{ Args: { "p_challenge_id": number }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"auto_confirm_results":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"block_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"blocked_pair":
{ Args: { "p_a": string,"p_b": string }; Returns: boolean
                           },
"broadcast_court_count":
{ Args: { "p_court_id": number }; Returns: undefined
                           },
"cancel_challenge":
{ Args: { "p_challenge_id": number }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"challenge_rows":
{ Args: { "p_uid": string }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"challenge_status":
{ Args: { "p_opponent_id": string }; Returns: string
                           },
"challenge_status_for":
{ Args: { "p_opponent_id": string,"p_uid": string }; Returns: string
                           },
"check_in":
{ Args: { "p_court_id": number,"p_lat": number,"p_lng": number }; Returns: {
              "check_in_id": number,
"checked_in_at": string,
"checked_out_at": string | null,
"court_id": number,
"expires_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "check_ins"
        isOneToOne: true
        isSetofReturn: false
      } },
"check_out":
{ Args: Record<PropertyKey, never>; Returns: {
              "check_in_id": number,
"checked_in_at": string,
"checked_out_at": string | null,
"court_id": number,
"expires_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "check_ins"
        isOneToOne: true
        isSetofReturn: false
      } },
"check_out_if_away":
{ Args: { "p_lat": number,"p_lng": number }; Returns: string
                           },
"complete_profile":
{ Args: { "p_height_cm"?: number,"p_home_court_id"?: number,"p_level": string,"p_position"?: string,"p_real_name"?: string,"p_tags"?: (string)[],"p_username": string }; Returns: {
              "appeal_count": number,
"created_at": string,
"elo": number,
"height_cm": number | null,
"home_court_id": number | null,
"onboarded_at": string | null,
"open_to_challenges": boolean,
"position": string | null,
"ranked_banned_until": string | null,
"real_name": string | null,
"tags": (string)[] | null,
"user_id": string,
"username": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_profile_for_user":
{ Args: { "p_height_cm"?: number,"p_home_court_id"?: number,"p_level": string,"p_position"?: string,"p_real_name"?: string,"p_tags"?: (string)[],"p_user_id": string,"p_username": string }; Returns: {
              "appeal_count": number,
"created_at": string,
"elo": number,
"height_cm": number | null,
"home_court_id": number | null,
"onboarded_at": string | null,
"open_to_challenges": boolean,
"position": string | null,
"ranked_banned_until": string | null,
"real_name": string | null,
"tags": (string)[] | null,
"user_id": string,
"username": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_kotc_here":
{ Args: { "p_session_id": number }; Returns: undefined
                           },
"confirm_result":
{ Args: { "p_game_id": number }; Returns: {
              "elo_after": number,"elo_before": number,"game_id": number
            }[]
                           },
"confirm_still_here":
{ Args: { "p_answer": boolean,"p_check_in_id": number }; Returns: {
              "check_in_id": number,
"checked_in_at": string,
"checked_out_at": string | null,
"court_id": number,
"expires_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "check_ins"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_challenge":
{ Args: { "p_court_id": number,"p_duration_minutes": number,"p_opponent_id": string,"p_ranked": boolean,"p_starts_at": string }; Returns: number
                           },
"decline_challenge":
{ Args: { "p_challenge_id": number }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"dispute_result":
{ Args: { "p_game_id": number }; Returns: {
              "challenge_id": number | null,
"confirmed_at": string | null,
"court_id": number,
"created_at": string,
"disputed_at": string | null,
"game_id": number,
"ranked": boolean,
"reported_by": string | null,
"session_id": number | null,
"status": string,
"winning_side": number
            }
                          SetofOptions: {
        from: "*"
        to: "games"
        isOneToOne: true
        isSetofReturn: false
      } },
"elo_delta":
{ Args: { "p_loser_elo": number,"p_winner_elo": number }; Returns: number
                           },
"email_exists":
{ Args: { "p_email": string }; Returns: boolean
                           },
"expire_check_ins":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"finalize_confirmed_game":
{ Args: { "p_game_id": number }; Returns: undefined
                           },
"first_available_username":
{ Args: { "p_names": (string)[] }; Returns: string
                           },
"get_challenge":
{ Args: { "p_challenge_id": number }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_court":
{ Args: { "p_court_id": number }; Returns: {
              "avg_elo": number,"court_id": number,"double_rim": boolean,"hoop_count": number,"indoor": boolean,"kotc_waiting": number,"latitude": number,"lit": boolean,"longitude": number,"name": string,"net": boolean,"player_count": number,"session_live": boolean,"status": string,"surface": string
            }[]
                           },
"get_court_players":
{ Args: { "p_court_id": number }; Returns: {
              "checked_in_at": string,"elo": number,"real_name": string,"user_id": string,"username": string
            }[]
                           },
"get_court_sessions":
{ Args: { "p_court_id": number }; Returns: Json
                           },
"get_my_blocks":
{ Args: Record<PropertyKey, never>; Returns: {
              "blocked_at": string,"user_id": string,"username": string
            }[]
                           },
"get_my_check_in":
{ Args: Record<PropertyKey, never>; Returns: {
              "check_in_id": number,
"checked_in_at": string,
"checked_out_at": string | null,
"court_id": number,
"expires_at": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "check_ins"
        isOneToOne: false
        isSetofReturn: true
      } },
"has_overlapping_match":
{ Args: { "p_duration_minutes": number,"p_ignore_id"?: number,"p_starts_at": string,"p_uid": string }; Returns: boolean
                           },
"has_overlapping_sent_challenge":
{ Args: { "p_duration_minutes": number,"p_starts_at": string,"p_uid": string }; Returns: boolean
                           },
"increment_appeal_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_blocked_between":
{ Args: { "p_other": string }; Returns: boolean
                           },
"is_checked_in_at":
{ Args: { "p_court_id": number }; Returns: boolean
                           },
"is_username_available":
{ Args: { "name": string }; Returns: boolean
                           },
"join_kotc_session":
{ Args: { "p_session_id": number }; Returns: undefined
                           },
"kotc_active":
{ Args: { "p_session_id": number,"p_user_id": string }; Returns: boolean
                           },
"kotc_after_dispute":
{ Args: { "p_game_id": number }; Returns: undefined
                           },
"kotc_after_result":
{ Args: { "p_game_id": number }; Returns: undefined
                           },
"kotc_expire_here":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"kotc_expire_locked":
{ Args: { "p_session_id": number }; Returns: boolean
                           },
"kotc_leave_member":
{ Args: { "p_reason": string,"p_session_id": number,"p_user_id": string }; Returns: undefined
                           },
"kotc_lock_player_sessions":
{ Args: { "p_also": number,"p_user_id": string }; Returns: undefined
                           },
"kotc_make_king":
{ Args: { "p_session_id": number,"p_streak": number,"p_user_id": string }; Returns: undefined
                           },
"kotc_notify":
{ Args: { "p_court_id": number }; Returns: undefined
                           },
"kotc_player_json":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"kotc_ranked_paused":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"kotc_session_json":
{ Args: { "p_session_id": number }; Returns: Json
                           },
"kotc_settle":
{ Args: { "p_session_id": number }; Returns: undefined
                           },
"kotc_switch_away":
{ Args: { "p_except": number,"p_user_id": string }; Returns: undefined
                           },
"kotc_to_back":
{ Args: { "p_session_id": number,"p_user_id": string }; Returns: undefined
                           },
"leave_kotc_session":
{ Args: { "p_session_id": number }; Returns: undefined
                           },
"list_my_challenges":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"lock_my_challenge":
{ Args: { "p_challenge_id": number,"p_uid": string }; Returns: {
              "challenge_id": number,
"challenger_id": string,
"closed_at": string | null,
"court_id": number,
"created_at": string,
"duration_minutes": number,
"opponent_id": string,
"ranked": boolean,
"started_at": string | null,
"starts_at": string,
"status": string
            }
                          SetofOptions: {
        from: "*"
        to: "challenges"
        isOneToOne: true
        isSetofReturn: false
      } },
"lock_players":
{ Args: { "p_a": string,"p_b": string }; Returns: undefined
                           },
"match_readiness":
{ Args: { "p_challenge_id": number }; Returns: {
              "opponent_checked_in": boolean,"you_checked_in": boolean
            }[]
                           },
"nearby_courts":
{ Args: { "p_lat": number,"p_limit"?: number,"p_lng": number,"p_radius_m"?: number }; Returns: {
              "avg_elo": number,"court_id": number,"distance_m": number,"kotc_waiting": number,"latitude": number,"longitude": number,"name": string,"player_count": number,"session_live": boolean,"status": string
            }[]
                           },
"pending_challenge_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"played_in":
{ Args: { "p_game_id": number }; Returns: boolean
                           },
"player_profile":
{ Args: { "p_user_id": string }; Returns: {
              "elo": number,"open_to_challenges": boolean,"real_name": string,"user_id": string,"username": string
            }[]
                           },
"player_record":
{ Args: { "p_user_id": string }; Returns: {
              "losses": number,"recent": (string)[],"streak": number,"wins": number
            }[]
                           },
"preview_elo":
{ Args: { "p_opponent_id": string }; Returns: {
              "lose": number,"win": number
            }[]
                           },
"report_kotc_result":
{ Args: { "p_session_id": number,"p_winner_id": string }; Returns: number
                           },
"report_result":
{ Args: { "p_challenge_id": number,"p_winner_id": string }; Returns: number
                           },
"report_user":
{ Args: { "p_reason": string,"p_user_id": string }; Returns: undefined
                           },
"require_challengeable_player":
{ Args: { "p_opponent_id": string,"p_uid": string }; Returns: undefined
                           },
"require_pending":
{ Args: { "p_challenge": Omit<Database["public"]['Tables']["challenges"]['Row'], Database["public"]['Tables']["challenges"]['ComputedFields']> }; Returns: undefined
                           },
"search_players":
{ Args: { "p_query": string }; Returns: {
              "elo": number,"real_name": string,"user_id": string,"username": string
            }[]
                           },
"start_kotc_session":
{ Args: { "p_court_id": number,"p_ranked": boolean }; Returns: number
                           },
"start_match":
{ Args: { "p_challenge_id": number }; Returns: Database["public"]['CompositeTypes']["challenge_row"][]
                          SetofOptions: {
        from: "*"
        to: "challenge_row"
        isOneToOne: false
        isSetofReturn: true
      } },
"take_rate_limit":
{ Args: { "p_bucket": string,"p_limit": number,"p_window": string }; Returns: boolean
                           },
"unblock_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "challenge_row": {
                        "challenge_id": number | null,"direction": string | null,"status": string | null,"opponent_id": string | null,"opponent_real_name": string | null,"opponent_username": string | null,"opponent_elo": number | null,"ranked": boolean | null,"court_id": number | null,"court_name": string | null,"starts_at": string | null,"duration_minutes": number | null,"closed_at": string | null,"game_id": number | null,"game_status": string | null,"winner_id": string | null,"reported_by": string | null,"started_at": string | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
