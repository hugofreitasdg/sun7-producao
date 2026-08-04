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
      audit_log: {
        Row: {
          action: string
          created_at: string
          details: string | null
          id: string
          order_code: string | null
          order_id: string | null
          user_id: string | null
          user_name: string
        }
        Insert: {
          action: string
          created_at?: string
          details?: string | null
          id?: string
          order_code?: string | null
          order_id?: string | null
          user_id?: string | null
          user_name?: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: string | null
          id?: string
          order_code?: string | null
          order_id?: string | null
          user_id?: string | null
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address_number: string | null
          birth_date: string | null
          cep: string | null
          created_at: string
          document_number: string | null
          document_type: string
          email: string | null
          id: string
          name: string
          phone: string
          state: string | null
        }
        Insert: {
          address_number?: string | null
          birth_date?: string | null
          cep?: string | null
          created_at?: string
          document_number?: string | null
          document_type?: string
          email?: string | null
          id?: string
          name: string
          phone?: string
          state?: string | null
        }
        Update: {
          address_number?: string | null
          birth_date?: string | null
          cep?: string | null
          created_at?: string
          document_number?: string | null
          document_type?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string
          state?: string | null
        }
        Relationships: []
      }
      commission_settings: {
        Row: {
          created_at: string
          id: string
          percent: number
          salesperson_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          percent?: number
          salesperson_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          percent?: number
          salesperson_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      external_cuts: {
        Row: {
          condition: string | null
          created_at: string
          created_by_name: string | null
          cutter_name: string
          due_at: string
          fabric_description: string | null
          id: string
          notes: string | null
          order_id: string
          quantity_received: number | null
          quantity_sent: number
          released: boolean
          returned_at: string | null
          sent_at: string
          updated_at: string
        }
        Insert: {
          condition?: string | null
          created_at?: string
          created_by_name?: string | null
          cutter_name: string
          due_at: string
          fabric_description?: string | null
          id?: string
          notes?: string | null
          order_id: string
          quantity_received?: number | null
          quantity_sent?: number
          released?: boolean
          returned_at?: string | null
          sent_at: string
          updated_at?: string
        }
        Update: {
          condition?: string | null
          created_at?: string
          created_by_name?: string | null
          cutter_name?: string
          due_at?: string
          fabric_description?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          quantity_received?: number | null
          quantity_sent?: number
          released?: boolean
          returned_at?: string | null
          sent_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_cuts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          order_id: string | null
          read_at: string | null
          target_role: Database["public"]["Enums"]["app_role"] | null
          target_user_id: string | null
          title: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          order_id?: string | null
          read_at?: string | null
          target_role?: Database["public"]["Enums"]["app_role"] | null
          target_user_id?: string | null
          title?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          order_id?: string | null
          read_at?: string | null
          target_role?: Database["public"]["Enums"]["app_role"] | null
          target_user_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_assignments: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          order_id: string
          produced: number
          produced_grid: Json
          quantity: number
          seamstress_id: string
          seamstress_name: string
          size_grid: Json
          updated_at: string
        }
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          order_id: string
          produced?: number
          produced_grid?: Json
          quantity?: number
          seamstress_id: string
          seamstress_name?: string
          size_grid?: Json
          updated_at?: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          order_id?: string
          produced?: number
          produced_grid?: Json
          quantity?: number
          seamstress_id?: string
          seamstress_name?: string
          size_grid?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_files: {
        Row: {
          category: string
          created_at: string
          file_name: string
          file_type: string
          file_url: string
          id: string
          order_id: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          file_name: string
          file_type?: string
          file_url: string
          id?: string
          order_id: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          file_name?: string
          file_type?: string
          file_url?: string
          id?: string
          order_id?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_files_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_name: string | null
          id: string
          notes: string | null
          order_id: string
          status_from: string | null
          status_to: string | null
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          id?: string
          notes?: string | null
          order_id: string
          status_from?: string | null
          status_to?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          status_from?: string | null
          status_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_notes: {
        Row: {
          author_id: string | null
          author_name: string | null
          content: string
          created_at: string
          id: string
          note_type: string
          order_id: string
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          content: string
          created_at?: string
          id?: string
          note_type?: string
          order_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          content?: string
          created_at?: string
          id?: string
          note_type?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          notes: string | null
          order_id: string
          paid_at: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          order_id: string
          paid_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          paid_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount_received: number
          application_order: string | null
          approved_art: string | null
          archived: boolean
          carrier: string | null
          client_folder_url: string | null
          client_id: string | null
          code: string
          color: string
          concluded_at: string | null
          created_at: string
          created_by: string
          customization_type: string
          customizations: string[]
          deadline: string | null
          delivered_at: string | null
          design: string
          discount_approval: string
          discount_type: string
          discount_value: number
          fabric_type: string
          final_price: number
          follow_up_sent_at: string | null
          has_rhinestones: boolean
          id: string
          kanban: string
          packaging: string | null
          partial_production: number | null
          payment_condition: string
          payment_date: string | null
          payment_method: string
          payment_notes: string | null
          payment_status: string
          priority: string
          quantity: number
          quote_sent_at: string | null
          reference_image: string | null
          rework_active: boolean
          rework_count: number
          rework_description: string | null
          rework_quantity: number | null
          rework_reason: string | null
          rework_target: string | null
          rhinestone_returned_at: string | null
          rhinestone_sent_at: string | null
          rhinestone_supplier: string | null
          rhinestones_applied: boolean
          salesperson_id: string | null
          salesperson_name: string
          seamstress_id: string | null
          seamstress_name: string | null
          shipped_at: string | null
          shipping_method: string
          shipping_notes: string | null
          shipping_obs: string | null
          size_grid: Json
          sizes: string
          status: string
          total_price: number
          tracking_code: string | null
          unit_price: number
          updated_at: string
        }
        Insert: {
          amount_received?: number
          application_order?: string | null
          approved_art?: string | null
          archived?: boolean
          carrier?: string | null
          client_folder_url?: string | null
          client_id?: string | null
          code?: string
          color?: string
          concluded_at?: string | null
          created_at?: string
          created_by?: string
          customization_type?: string
          customizations?: string[]
          deadline?: string | null
          delivered_at?: string | null
          design?: string
          discount_approval?: string
          discount_type?: string
          discount_value?: number
          fabric_type?: string
          final_price?: number
          follow_up_sent_at?: string | null
          has_rhinestones?: boolean
          id?: string
          kanban?: string
          packaging?: string | null
          partial_production?: number | null
          payment_condition?: string
          payment_date?: string | null
          payment_method?: string
          payment_notes?: string | null
          payment_status?: string
          priority?: string
          quantity?: number
          quote_sent_at?: string | null
          reference_image?: string | null
          rework_active?: boolean
          rework_count?: number
          rework_description?: string | null
          rework_quantity?: number | null
          rework_reason?: string | null
          rework_target?: string | null
          rhinestone_returned_at?: string | null
          rhinestone_sent_at?: string | null
          rhinestone_supplier?: string | null
          rhinestones_applied?: boolean
          salesperson_id?: string | null
          salesperson_name?: string
          seamstress_id?: string | null
          seamstress_name?: string | null
          shipped_at?: string | null
          shipping_method?: string
          shipping_notes?: string | null
          shipping_obs?: string | null
          size_grid?: Json
          sizes?: string
          status?: string
          total_price?: number
          tracking_code?: string | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          amount_received?: number
          application_order?: string | null
          approved_art?: string | null
          archived?: boolean
          carrier?: string | null
          client_folder_url?: string | null
          client_id?: string | null
          code?: string
          color?: string
          concluded_at?: string | null
          created_at?: string
          created_by?: string
          customization_type?: string
          customizations?: string[]
          deadline?: string | null
          delivered_at?: string | null
          design?: string
          discount_approval?: string
          discount_type?: string
          discount_value?: number
          fabric_type?: string
          final_price?: number
          follow_up_sent_at?: string | null
          has_rhinestones?: boolean
          id?: string
          kanban?: string
          packaging?: string | null
          partial_production?: number | null
          payment_condition?: string
          payment_date?: string | null
          payment_method?: string
          payment_notes?: string | null
          payment_status?: string
          priority?: string
          quantity?: number
          quote_sent_at?: string | null
          reference_image?: string | null
          rework_active?: boolean
          rework_count?: number
          rework_description?: string | null
          rework_quantity?: number | null
          rework_reason?: string | null
          rework_target?: string | null
          rhinestone_returned_at?: string | null
          rhinestone_sent_at?: string | null
          rhinestone_supplier?: string | null
          rhinestones_applied?: boolean
          salesperson_id?: string | null
          salesperson_name?: string
          seamstress_id?: string | null
          seamstress_name?: string | null
          shipped_at?: string | null
          shipping_method?: string
          shipping_notes?: string | null
          shipping_obs?: string | null
          size_grid?: Json
          sizes?: string
          status?: string
          total_price?: number
          tracking_code?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          email?: string
          id: string
          name?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      purchase_requests: {
        Row: {
          actual_value: number | null
          approved_at: string | null
          approved_by_name: string | null
          created_at: string
          estimated_value: number
          id: string
          item: string
          notes: string | null
          order_id: string | null
          received_at: string | null
          requested_by: string | null
          requested_by_name: string | null
          status: string
          supplier: string | null
          updated_at: string
        }
        Insert: {
          actual_value?: number | null
          approved_at?: string | null
          approved_by_name?: string | null
          created_at?: string
          estimated_value?: number
          id?: string
          item: string
          notes?: string | null
          order_id?: string | null
          received_at?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Update: {
          actual_value?: number | null
          approved_at?: string | null
          approved_by_name?: string | null
          created_at?: string
          estimated_value?: number
          id?: string
          item?: string
          notes?: string | null
          order_id?: string | null
          received_at?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          created_at: string
          description: string | null
          id: string
          kind: string
          min_quantity: number
          name: string
          quantity: number
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          kind?: string
          min_quantity?: number
          name: string
          quantity?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          kind?: string
          min_quantity?: number
          name?: string
          quantity?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          item_id: string
          movement_type: string
          notes: string | null
          order_id: string | null
          quantity: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_id: string
          movement_type?: string
          notes?: string | null
          order_id?: string | null
          quantity?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          item_id?: string
          movement_type?: string
          notes?: string | null
          order_id?: string | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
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
      [_ in never]: never
    }
    Enums: {
      app_role:
        | "proprietario"
        | "gerente"
        | "vendedor"
        | "impressor"
        | "costureira"
        | "acabamento"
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
      app_role: [
        "proprietario",
        "gerente",
        "vendedor",
        "impressor",
        "costureira",
        "acabamento",
      ],
    },
  },
} as const
