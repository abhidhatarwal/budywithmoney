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
      badges: {
        Row: {
          awarded_by: string
          code: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_by?: string
          code: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          awarded_by?: string
          code?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      big_spending_categories: {
        Row: {
          color: string | null
          created_at: string
          icon: string | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      big_spendings: {
        Row: {
          amount: number
          category: string
          created_at: string
          date: string
          id: string
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      custom_ledgers: {
        Row: {
          created_at: string
          hidden: boolean
          id: string
          name: string
          side: string
          synced: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hidden?: boolean
          id?: string
          name: string
          side: string
          synced?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          hidden?: boolean
          id?: string
          name?: string
          side?: string
          synced?: boolean
          user_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      incoming: {
        Row: {
          amount: number
          created_at: string
          id: string
          is_default: boolean
          kind: string
          month: number
          people: NonNullable<Json>
          sort_order: number
          source: string
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          is_default?: boolean
          kind?: string
          month?: number
          people?: NonNullable<Json>
          sort_order?: number
          source: string
          updated_at?: string
          user_id: string
          year?: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          is_default?: boolean
          kind?: string
          month?: number
          people?: NonNullable<Json>
          sort_order?: number
          source?: string
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      ledger_adjustments: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          ledger_entry_id: string
          notes: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          ledger_entry_id: string
          notes?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          ledger_entry_id?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_adjustments_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          amount: number
          created_at: string
          custom_ledger_id: string | null
          date: string
          emi_end_month: number | null
          emi_end_year: number | null
          emi_months: number | null
          group_name: string | null
          id: string
          is_settled: boolean
          ledger_type: string
          notes: string | null
          person_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          custom_ledger_id?: string | null
          date?: string
          emi_end_month?: number | null
          emi_end_year?: number | null
          emi_months?: number | null
          group_name?: string | null
          id?: string
          is_settled?: boolean
          ledger_type: string
          notes?: string | null
          person_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          custom_ledger_id?: string | null
          date?: string
          emi_end_month?: number | null
          emi_end_year?: number | null
          emi_months?: number | null
          group_name?: string | null
          id?: string
          is_settled?: boolean
          ledger_type?: string
          notes?: string | null
          person_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ledger_month_flags: {
        Row: {
          created_at: string
          flag: string
          id: string
          ledger_id: string
          month: number
          user_id: string
          value: boolean
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flag: string
          id?: string
          ledger_id: string
          month: number
          user_id: string
          value?: boolean
          year: number
        }
        Update: {
          created_at?: string
          flag?: string
          id?: string
          ledger_id?: string
          month?: number
          user_id?: string
          value?: boolean
          year?: number
        }
        Relationships: []
      }
      net_worth_items: {
        Row: {
          amount: number
          amount_override: boolean
          created_at: string
          id: string
          included: boolean
          item_key: string | null
          kind: string
          label: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          amount_override?: boolean
          created_at?: string
          id?: string
          included?: boolean
          item_key?: string | null
          kind: string
          label: string
          source?: string
          user_id: string
        }
        Update: {
          amount?: number
          amount_override?: boolean
          created_at?: string
          id?: string
          included?: boolean
          item_key?: string | null
          kind?: string
          label?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      outgoing: {
        Row: {
          amount: number
          category: string
          created_at: string
          id: string
          is_default: boolean
          kind: string
          month: number
          sort_order: number
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category: string
          created_at?: string
          id?: string
          is_default?: boolean
          kind?: string
          month?: number
          sort_order?: number
          updated_at?: string
          user_id: string
          year?: number
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          id?: string
          is_default?: boolean
          kind?: string
          month?: number
          sort_order?: number
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          display_name: string | null
          id: string
          last_active_at: string
          monthly_salary: number | null
          phone: string | null
          salary_date: number | null
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          display_name?: string | null
          id?: string
          last_active_at?: string
          monthly_salary?: number | null
          phone?: string | null
          salary_date?: number | null
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          display_name?: string | null
          id?: string
          last_active_at?: string
          monthly_salary?: number | null
          phone?: string | null
          salary_date?: number | null
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      salary_budget: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          month: number
          planned: number
          sort_order: number
          source: string
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          month?: number
          planned?: number
          sort_order?: number
          source: string
          updated_at?: string
          user_id: string
          year?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          month?: number
          planned?: number
          sort_order?: number
          source?: string
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      savings: {
        Row: {
          amount_invested: number
          created_at: string
          current_value: number
          id: string
          month: number
          name: string
          notes: string | null
          sort_order: number
          type: string
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount_invested?: number
          created_at?: string
          current_value?: number
          id?: string
          month?: number
          name: string
          notes?: string | null
          sort_order?: number
          type?: string
          updated_at?: string
          user_id: string
          year?: number
        }
        Update: {
          amount_invested?: number
          created_at?: string
          current_value?: number
          id?: string
          month?: number
          name?: string
          notes?: string | null
          sort_order?: number
          type?: string
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      shared_badges: {
        Row: {
          badge_code: string
          badge_icon: string | null
          badge_name: string | null
          created_at: string
          from_user_id: string
          id: string
          to_user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_code: string
          badge_icon?: string | null
          badge_name?: string | null
          created_at?: string
          from_user_id: string
          id?: string
          to_user_id: string
        }
        Update: {
          badge_code?: string
          badge_icon?: string | null
          badge_name?: string | null
          created_at?: string
          from_user_id?: string
          id?: string
          to_user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          category_id: string | null
          category_name: string
          created_at: string
          date: string
          deduct_from_id: string | null
          deduct_from_name: string | null
          id: string
          is_unsettled: boolean
          notes: string | null
          payment_method: string
          raw_share_text: string | null
          receipt_image_url: string | null
          to_be_paid_id: string | null
          to_be_paid_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category_id?: string | null
          category_name: string
          created_at?: string
          date?: string
          deduct_from_id?: string | null
          deduct_from_name?: string | null
          id?: string
          is_unsettled?: boolean
          notes?: string | null
          payment_method?: string
          raw_share_text?: string | null
          receipt_image_url?: string | null
          to_be_paid_id?: string | null
          to_be_paid_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          category_name?: string
          created_at?: string
          date?: string
          deduct_from_id?: string | null
          deduct_from_name?: string | null
          id?: string
          is_unsettled?: boolean
          notes?: string | null
          payment_method?: string
          raw_share_text?: string | null
          receipt_image_url?: string | null
          to_be_paid_id?: string | null
          to_be_paid_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "salary_budget"
            referencedColumns: ["id"]
          },
        ]
      }
      user_page_settings: {
        Row: {
          enabled_pages: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled_pages?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled_pages?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_profiles_public: {
        Args: { ids: string[] }
        Returns: {
          avatar_url: string
          display_name: string
          last_active_at: string
          user_id: string
          username: string
        }[]
      }
      search_profiles: {
        Args: { term: string }
        Returns: {
          avatar_url: string
          display_name: string
          user_id: string
          username: string
        }[]
      }
      touch_profile_activity: {
        Args: Record<PropertyKey, never>
        Returns: undefined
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
    Enums: {},
  },
} as const
