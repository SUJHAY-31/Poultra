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
      bird_batches: {
        Row: {
          age_weeks: number
          avg_weight_kg: number | null
          batch_code: string
          bird_count: number
          breed: string | null
          created_at: string
          farm_id: string
          health_status: Database["public"]["Enums"]["health_status"]
          id: string
          notes: string | null
          owner_id: string
          updated_at: string
          vaccination_status: string | null
        }
        Insert: {
          age_weeks?: number
          avg_weight_kg?: number | null
          batch_code: string
          bird_count?: number
          breed?: string | null
          created_at?: string
          farm_id: string
          health_status?: Database["public"]["Enums"]["health_status"]
          id?: string
          notes?: string | null
          owner_id: string
          updated_at?: string
          vaccination_status?: string | null
        }
        Update: {
          age_weeks?: number
          avg_weight_kg?: number | null
          batch_code?: string
          bird_count?: number
          breed?: string | null
          created_at?: string
          farm_id?: string
          health_status?: Database["public"]["Enums"]["health_status"]
          id?: string
          notes?: string | null
          owner_id?: string
          updated_at?: string
          vaccination_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bird_batches_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      smart_entry_submissions: {
        Row: {
          id: string
          owner_id: string
          farm_id: string
          batch_id: string
          operational_date: string
          request_key: string
          measurements: Json
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      climate_logs: {
        Row: {
          id: string
          farm_id: string
          temperature: number
          humidity: number
          wind_speed: number | null
          rainfall: number | null
          weather_condition: string
          latitude: number | null
          longitude: number | null
          created_at: string
        }
        Insert: {
          id?: string
          farm_id: string
          temperature: number
          humidity: number
          wind_speed: number | null
          rainfall: number | null
          weather_condition: string
          latitude: number | null
          longitude: number | null
          created_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["climate_logs"]["Insert"]>
        Relationships: []
      }
      egg_production: {
        Row: {
          broken_count: number
          created_at: string
          egg_count: number
          farm_id: string
          id: string
          notes: string | null
          owner_id: string
          production_date: string
        }
        Insert: {
          broken_count?: number
          created_at?: string
          egg_count?: number
          farm_id: string
          id?: string
          notes?: string | null
          owner_id: string
          production_date?: string
        }
        Update: {
          broken_count?: number
          created_at?: string
          egg_count?: number
          farm_id?: string
          id?: string
          notes?: string | null
          owner_id?: string
          production_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_production_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      environment_readings: {
        Row: {
          farm_id: string
          humidity_pct: number | null
          id: string
          owner_id: string
          recorded_at: string
          temperature_c: number | null
        }
        Insert: {
          farm_id: string
          humidity_pct?: number | null
          id?: string
          owner_id: string
          recorded_at?: string
          temperature_c?: number | null
        }
        Update: {
          farm_id?: string
          humidity_pct?: number | null
          id?: string
          owner_id?: string
          recorded_at?: string
          temperature_c?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "environment_readings_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          description: string | null
          expense_date: string
          farm_id: string | null
          id: string
          owner_id: string
        }
        Insert: {
          amount?: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description?: string | null
          expense_date?: string
          farm_id?: string | null
          id?: string
          owner_id: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description?: string | null
          expense_date?: string
          farm_id?: string | null
          id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      farms: {
        Row: {
          bird_count: number
          breed_type: string | null
          capacity: number
          created_at: string
          id: string
          location: string | null
          name: string
          owner_id: string
          status: Database["public"]["Enums"]["farm_status"]
          updated_at: string
        }
        Insert: {
          bird_count?: number
          breed_type?: string | null
          capacity?: number
          created_at?: string
          id?: string
          location?: string | null
          name: string
          owner_id: string
          status?: Database["public"]["Enums"]["farm_status"]
          updated_at?: string
        }
        Update: {
          bird_count?: number
          breed_type?: string | null
          capacity?: number
          created_at?: string
          id?: string
          location?: string | null
          name?: string
          owner_id?: string
          status?: Database["public"]["Enums"]["farm_status"]
          updated_at?: string
        }
        Relationships: []
      }
      feed_records: {
        Row: {
          consumed_kg: number
          cost: number
          created_at: string
          farm_id: string
          feed_type: string
          id: string
          owner_id: string
          purchase_date: string
          quantity_kg: number
          supplier: string | null
        }
        Insert: {
          consumed_kg?: number
          cost?: number
          created_at?: string
          farm_id: string
          feed_type: string
          id?: string
          owner_id: string
          purchase_date?: string
          quantity_kg?: number
          supplier?: string | null
        }
        Update: {
          consumed_kg?: number
          cost?: number
          created_at?: string
          farm_id?: string
          feed_type?: string
          id?: string
          owner_id?: string
          purchase_date?: string
          quantity_kg?: number
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feed_records_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      health_records: {
        Row: {
          batch_id: string | null
          created_at: string
          disease: string | null
          farm_id: string
          id: string
          notes: string | null
          owner_id: string
          record_date: string
          recovered: boolean
          symptoms: string | null
          treatment: string | null
          vaccination: string | null
        }
        Insert: {
          batch_id?: string | null
          created_at?: string
          disease?: string | null
          farm_id: string
          id?: string
          notes?: string | null
          owner_id: string
          record_date?: string
          recovered?: boolean
          symptoms?: string | null
          treatment?: string | null
          vaccination?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          disease?: string | null
          farm_id?: string
          id?: string
          notes?: string | null
          owner_id?: string
          record_date?: string
          recovered?: boolean
          symptoms?: string | null
          treatment?: string | null
          vaccination?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "health_records_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "bird_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_records_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      income: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["income_category"]
          created_at: string
          description: string | null
          farm_id: string | null
          id: string
          income_date: string
          owner_id: string
        }
        Insert: {
          amount?: number
          category: Database["public"]["Enums"]["income_category"]
          created_at?: string
          description?: string | null
          farm_id?: string | null
          id?: string
          income_date?: string
          owner_id: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["income_category"]
          created_at?: string
          description?: string | null
          farm_id?: string | null
          id?: string
          income_date?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "income_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "farms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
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
      commit_smart_entry: {
        Args: { p_key: string; p_farm: string; p_batch: string; p_date: string; p_values: Json }
        Returns: string
      }
      smart_feed_totals: {
        Args: { p_start: string; p_end: string }
        Returns: { farm_id: string; operational_date: string; kilograms: number }[]
      }
      smart_entry_activity: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; farm_id: string; batch_id: string; operational_date: string; measurements: Json; created_at: string }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "manager" | "worker"
      expense_category: "feed" | "medicine" | "electricity" | "labour" | "misc"
      farm_status: "active" | "inactive" | "maintenance"
      health_status: "healthy" | "sick" | "recovering" | "critical"
      income_category: "egg_sales" | "bird_sales" | "other"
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
    Enums: {
      app_role: ["admin", "manager", "worker"],
      expense_category: ["feed", "medicine", "electricity", "labour", "misc"],
      farm_status: ["active", "inactive", "maintenance"],
      health_status: ["healthy", "sick", "recovering", "critical"],
      income_category: ["egg_sales", "bird_sales", "other"],
    },
  },
} as const
