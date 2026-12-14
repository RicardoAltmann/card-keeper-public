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
      card_identifiers: {
        Row: {
          mtgjson_uuid: string
          scryfall_id: string
          updated_at: string
        }
        Insert: {
          mtgjson_uuid: string
          scryfall_id: string
          updated_at?: string
        }
        Update: {
          mtgjson_uuid?: string
          scryfall_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_prices: {
        Row: {
          currency: string
          finish: string
          mtgjson_uuid: string
          price: number | null
          price_date: string | null
          source: string
          updated_at: string
        }
        Insert: {
          currency?: string
          finish: string
          mtgjson_uuid: string
          price?: number | null
          price_date?: string | null
          source: string
          updated_at?: string
        }
        Update: {
          currency?: string
          finish?: string
          mtgjson_uuid?: string
          price?: number | null
          price_date?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      cards: {
        Row: {
          added_at: string
          altered: boolean
          collection_id: string
          collector_number: string
          condition: string
          foil: string
          id: string
          language: string
          manabox_id: number | null
          misprint: boolean
          name: string
          quantity: number
          rarity: string
          scryfall_id: string
          set_code: string
          set_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          added_at?: string
          altered?: boolean
          collection_id: string
          collector_number: string
          condition?: string
          foil?: string
          id?: string
          language?: string
          manabox_id?: number | null
          misprint?: boolean
          name: string
          quantity?: number
          rarity: string
          scryfall_id: string
          set_code: string
          set_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          altered?: boolean
          collection_id?: string
          collector_number?: string
          condition?: string
          foil?: string
          id?: string
          language?: string
          manabox_id?: number | null
          misprint?: boolean
          name?: string
          quantity?: number
          rarity?: string
          scryfall_id?: string
          set_code?: string
          set_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          parent_id: string | null
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collections_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          preferred_price_source: string
          username: string | null
        }
        Insert: {
          created_at?: string
          id: string
          preferred_price_source?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          preferred_price_source?: string
          username?: string | null
        }
        Relationships: []
      }
      scryfall_cache: {
        Row: {
          data: Json
          fetched_at: string
          image_url: string | null
          scryfall_id: string
        }
        Insert: {
          data: Json
          fetched_at?: string
          image_url?: string | null
          scryfall_id: string
        }
        Update: {
          data?: Json
          fetched_at?: string
          image_url?: string | null
          scryfall_id?: string
        }
        Relationships: []
      }
      sync_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          job_name: string
          result: Json | null
          started_at: string
          status: string
          triggered_by: string | null
        }
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          job_name: string
          result?: Json | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          job_name?: string
          result?: Json | null
          started_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      cards_valued: {
        Row: {
          added_at: string | null
          altered: boolean | null
          collection_id: string | null
          collector_number: string | null
          condition: string | null
          foil: string | null
          id: string | null
          image_url: string | null
          language: string | null
          manabox_id: number | null
          misprint: boolean | null
          name: string | null
          price_ck_usd: number | null
          price_cm_eur: number | null
          price_scryfall_usd: number | null
          price_tcg_usd: number | null
          price_updated_at: string | null
          quantity: number | null
          rarity: string | null
          scryfall_id: string | null
          set_code: string | null
          set_name: string | null
          updated_at: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cards_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      collection_totals: {
        Args: { p_collection_id?: string; p_source?: string; p_user_id: string }
        Returns: {
          card_count: number
          cards_without_price: number
          last_card_added_at: string
          market_value_usd: number
          oldest_price_at: string
          source_used: string
          unique_cards: number
        }[]
      }
      daily_activity: {
        Args: never
        Returns: {
          cards_added: number
          day: string
          unique_added: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
