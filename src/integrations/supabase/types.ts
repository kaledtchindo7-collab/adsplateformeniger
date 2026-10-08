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
      access_tokens: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          payment_id: string | null
          token: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          payment_id?: string | null
          token: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          payment_id?: string | null
          token?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_tokens_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      account_validations: {
        Row: {
          deadline_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          reason: string | null
          requested_at: string
          status: Database["public"]["Enums"]["account_status"]
          user_id: string
        }
        Insert: {
          deadline_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["account_status"]
          user_id: string
        }
        Update: {
          deadline_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["account_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_validations_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          id: string
          payload: Json | null
          target_id: string | null
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          id?: string
          payload?: Json | null
          target_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          id?: string
          payload?: Json | null
          target_id?: string | null
        }
        Relationships: []
      }
      admin_broadcasts: {
        Row: {
          active: boolean
          body: string
          created_at: string
          created_by: string | null
          id: string
          level: string
          title: string
        }
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          level?: string
          title: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          level?: string
          title?: string
        }
        Relationships: []
      }
      admin_tokens: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          label: string | null
          max_uses: number
          purpose: string
          token: string
          uses: number
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number
          purpose?: string
          token: string
          uses?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          max_uses?: number
          purpose?: string
          token?: string
          uses?: number
        }
        Relationships: []
      }
      ads_connect_posts: {
        Row: {
          author_id: string
          comments_count: number
          contact: string | null
          contenu: string
          created_at: string
          id: string
          likes_count: number
          media_url: string | null
          prix: number | null
          status: string
          titre: string | null
          type: string
          updated_at: string
        }
        Insert: {
          author_id: string
          comments_count?: number
          contact?: string | null
          contenu: string
          created_at?: string
          id?: string
          likes_count?: number
          media_url?: string | null
          prix?: number | null
          status?: string
          titre?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          comments_count?: number
          contact?: string | null
          contenu?: string
          created_at?: string
          id?: string
          likes_count?: number
          media_url?: string | null
          prix?: number | null
          status?: string
          titre?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      boutiques: {
        Row: {
          active: boolean
          color: string | null
          created_at: string
          description: string | null
          featured: boolean
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          color?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          color?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      cours: {
        Row: {
          created_at: string
          description: string | null
          duree_minutes: number | null
          formation_id: string
          id: string
          ordre: number
          titre: string
          type_fichier: string | null
          updated_at: string
          url_media: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          formation_id: string
          id?: string
          ordre?: number
          titre: string
          type_fichier?: string | null
          updated_at?: string
          url_media?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          duree_minutes?: number | null
          formation_id?: string
          id?: string
          ordre?: number
          titre?: string
          type_fichier?: string | null
          updated_at?: string
          url_media?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cours_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
        ]
      }
      formations: {
        Row: {
          categorie: string | null
          content_name: string | null
          content_path: string | null
          content_size: number | null
          countdown_end: string | null
          cover_path: string | null
          cover_url: string | null
          created_at: string
          creator_id: string
          description: string | null
          description_courte: string | null
          duree_estimee: string | null
          gratuite: boolean
          id: string
          langue: string | null
          niveau: string | null
          prix: number
          prix_promo: number | null
          reference: string | null
          statut: string
          titre: string
          type_fichier: string | null
          updated_at: string
          url_stockage: string | null
          ventes: number
          vues: number
        }
        Insert: {
          categorie?: string | null
          content_name?: string | null
          content_path?: string | null
          content_size?: number | null
          countdown_end?: string | null
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          creator_id: string
          description?: string | null
          description_courte?: string | null
          duree_estimee?: string | null
          gratuite?: boolean
          id?: string
          langue?: string | null
          niveau?: string | null
          prix?: number
          prix_promo?: number | null
          reference?: string | null
          statut?: string
          titre: string
          type_fichier?: string | null
          updated_at?: string
          url_stockage?: string | null
          ventes?: number
          vues?: number
        }
        Update: {
          categorie?: string | null
          content_name?: string | null
          content_path?: string | null
          content_size?: number | null
          countdown_end?: string | null
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          creator_id?: string
          description?: string | null
          description_courte?: string | null
          duree_estimee?: string | null
          gratuite?: boolean
          id?: string
          langue?: string | null
          niveau?: string | null
          prix?: number
          prix_promo?: number | null
          reference?: string | null
          statut?: string
          titre?: string
          type_fichier?: string | null
          updated_at?: string
          url_stockage?: string | null
          ventes?: number
          vues?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          id: string
          order_number: string
          platform_share: number
          product_id: string
          reseller_id: string | null
          reseller_share: number
          seller_id: string
          seller_share: number
          status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          id?: string
          order_number?: string
          platform_share: number
          product_id: string
          reseller_id?: string | null
          reseller_share?: number
          seller_id: string
          seller_share: number
          status?: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          id?: string
          order_number?: string
          platform_share?: number
          product_id?: string
          reseller_id?: string | null
          reseller_share?: number
          seller_id?: string
          seller_share?: number
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_requests: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          note: string | null
          proof_url: string | null
          reference: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method?: string
          note?: string | null
          proof_url?: string | null
          reference: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          note?: string | null
          proof_url?: string | null
          reference?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_requests_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      product_reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          image_url: string | null
          order_id: string | null
          product_id: string
          rating: number
          reported: boolean
          reviewer_id: string
          seller_replied_at: string | null
          seller_reply: string | null
          verified_purchase: boolean
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          order_id?: string | null
          product_id: string
          rating: number
          reported?: boolean
          reviewer_id: string
          seller_replied_at?: string | null
          seller_reply?: string | null
          verified_purchase?: boolean
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          order_id?: string | null
          product_id?: string
          rating?: number
          reported?: boolean
          reviewer_id?: string
          seller_replied_at?: string | null
          seller_reply?: string | null
          verified_purchase?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          boutique_id: string
          category: string | null
          created_at: string
          currency: string
          delegated_commission_pct: number
          description: string | null
          featured: boolean
          file_url: string | null
          id: string
          image_url: string | null
          images: string[] | null
          price: number
          rejection_reason: string | null
          sales_count: number
          seller_id: string
          slug: string | null
          status: Database["public"]["Enums"]["product_status"]
          title: string
          updated_at: string
        }
        Insert: {
          boutique_id: string
          category?: string | null
          created_at?: string
          currency?: string
          delegated_commission_pct?: number
          description?: string | null
          featured?: boolean
          file_url?: string | null
          id?: string
          image_url?: string | null
          images?: string[] | null
          price: number
          rejection_reason?: string | null
          sales_count?: number
          seller_id: string
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          title: string
          updated_at?: string
        }
        Update: {
          boutique_id?: string
          category?: string | null
          created_at?: string
          currency?: string
          delegated_commission_pct?: number
          description?: string | null
          featured?: boolean
          file_url?: string | null
          id?: string
          image_url?: string | null
          images?: string[] | null
          price?: number
          rejection_reason?: string | null
          sales_count?: number
          seller_id?: string
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_boutique_id_fkey"
            columns: ["boutique_id"]
            isOneToOne: false
            referencedRelation: "boutiques"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          country: string | null
          created_at: string
          full_name: string | null
          id: string
          member_number: number
          phone: string | null
          referral_code: string | null
          referred_by: string | null
          rejection_reason: string | null
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        Insert: {
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          member_number?: number
          phone?: string | null
          referral_code?: string | null
          referred_by?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          member_number?: number
          phone?: string | null
          referral_code?: string | null
          referred_by?: string | null
          rejection_reason?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: []
      }
      progressions_formations: {
        Row: {
          cours_id: string | null
          created_at: string
          formation_id: string
          id: string
          progression_pct: number
          termine: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          cours_id?: string | null
          created_at?: string
          formation_id: string
          id?: string
          progression_pct?: number
          termine?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          cours_id?: string | null
          created_at?: string
          formation_id?: string
          id?: string
          progression_pct?: number
          termine?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progressions_formations_cours_id_fkey"
            columns: ["cours_id"]
            isOneToOne: false
            referencedRelation: "cours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progressions_formations_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          max_uses: number | null
          uses_count: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          uses_count?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          uses_count?: number
        }
        Relationships: []
      }
      referrals: {
        Row: {
          code_used: string
          created_at: string
          id: string
          paid_at: string | null
          referred_id: string
          referrer_id: string
          reward_amount: number
          reward_paid: boolean
        }
        Insert: {
          code_used: string
          created_at?: string
          id?: string
          paid_at?: string | null
          referred_id: string
          referrer_id: string
          reward_amount?: number
          reward_paid?: boolean
        }
        Update: {
          code_used?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          referred_id?: string
          referrer_id?: string
          reward_amount?: number
          reward_paid?: boolean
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
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_stats: {
        Row: {
          active_referrals: number
          badges: Json
          level: string
          total_earned: number
          total_sales: number
          updated_at: string
          user_id: string
          xp: number
        }
        Insert: {
          active_referrals?: number
          badges?: Json
          level?: string
          total_earned?: number
          total_sales?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          active_referrals?: number
          badges?: Json
          level?: string
          total_earned?: number
          total_sales?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          metadata: Json | null
          reference: string | null
          related_id: string | null
          status: Database["public"]["Enums"]["tx_status"]
          type: Database["public"]["Enums"]["tx_type"]
          user_id: string
        }
        Insert: {
          amount: number
          balance_after?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          reference?: string | null
          related_id?: string | null
          status?: Database["public"]["Enums"]["tx_status"]
          type: Database["public"]["Enums"]["tx_type"]
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          metadata?: Json | null
          reference?: string | null
          related_id?: string | null
          status?: Database["public"]["Enums"]["tx_status"]
          type?: Database["public"]["Enums"]["tx_type"]
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          currency: string
          id: string
          pending_balance: number
          total_earned: number
          total_withdrawn: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          pending_balance?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          pending_balance?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_requests: {
        Row: {
          amount: number
          created_at: string
          destination: string
          id: string
          method: string
          note: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          destination: string
          id?: string
          method: string
          note?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          destination?: string
          id?: string
          method?: string
          note?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawal_requests_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      treasury_summary: {
        Row: {
          pending_payments: number | null
          pending_withdrawals: number | null
          total_deposits: number | null
          total_user_balances: number | null
          total_users: number | null
          total_withdrawals: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_adjust_balance: {
        Args: { _delta: number; _reason: string; _user_id: string }
        Returns: Json
      }
      approve_payment: { Args: { _payment_id: string }; Returns: Json }
      approve_payment_with_token: {
        Args: { _payment_id: string }
        Returns: Json
      }
      approve_withdrawal: { Args: { _id: string }; Returns: Json }
      decide_account_validation: {
        Args: { _approve: boolean; _reason?: string; _user_id: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      notify_user: {
        Args: {
          _body: string
          _link?: string
          _title: string
          _type: string
          _user_id: string
        }
        Returns: string
      }
      record_sale: {
        Args: { _product_id: string; _reseller_id?: string }
        Returns: Json
      }
      reject_payment: {
        Args: { _payment_id: string; _reason: string }
        Returns: Json
      }
      reject_withdrawal: {
        Args: { _id: string; _reason: string }
        Returns: Json
      }
      request_withdrawal: {
        Args: { _amount: number; _destination: string; _method: string }
        Returns: Json
      }
      transfer_funds: {
        Args: { _amount: number; _recipient: string }
        Returns: Json
      }
    }
    Enums: {
      account_status: "pending" | "active" | "rejected" | "banned"
      app_role: "user" | "admin" | "super_admin"
      order_status: "pending" | "paid" | "delivered" | "cancelled" | "refunded"
      payment_status: "pending" | "approved" | "rejected"
      product_status: "pending" | "active" | "rejected" | "suspended"
      tx_status: "pending" | "completed" | "failed" | "reversed"
      tx_type:
        | "deposit"
        | "withdrawal"
        | "sale"
        | "commission"
        | "referral"
        | "adjustment"
        | "fee"
        | "refund"
      withdrawal_status: "pending" | "processing" | "approved" | "rejected"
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
      account_status: ["pending", "active", "rejected", "banned"],
      app_role: ["user", "admin", "super_admin"],
      order_status: ["pending", "paid", "delivered", "cancelled", "refunded"],
      payment_status: ["pending", "approved", "rejected"],
      product_status: ["pending", "active", "rejected", "suspended"],
      tx_status: ["pending", "completed", "failed", "reversed"],
      tx_type: [
        "deposit",
        "withdrawal",
        "sale",
        "commission",
        "referral",
        "adjustment",
        "fee",
        "refund",
      ],
      withdrawal_status: ["pending", "processing", "approved", "rejected"],
    },
  },
} as const
