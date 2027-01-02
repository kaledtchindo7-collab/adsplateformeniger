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
        ComputedFields: never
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
        ComputedFields: never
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
      activation_payments: {
        Row: {
          activated_at: string | null
          amount: number
          checkout_url: string | null
          created_at: string
          currency: string
          id: string
          provider_checkout_id: string | null
          provider_transaction_id: string | null
          raw: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          amount: number
          checkout_url?: string | null
          created_at?: string
          currency?: string
          id?: string
          provider_checkout_id?: string | null
          provider_transaction_id?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          amount?: number
          checkout_url?: string | null
          created_at?: string
          currency?: string
          id?: string
          provider_checkout_id?: string | null
          provider_transaction_id?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activation_payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_alerts: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          link: string | null
          read: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          link?: string | null
          read?: boolean
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read?: boolean
          title?: string
        }
        Relationships: []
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      ads_rate_limits: {
        Row: {
          count: number
          name: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          name: string
          user_id: string
          window_start?: string
        }
        Update: {
          count?: number
          name?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      ai_assistant_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_assistant_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      boutiques: {
        Row: {
          active: boolean
          banner_url: string | null
          category: string | null
          city: string | null
          color: string | null
          created_at: string
          delivery_info: string | null
          description: string | null
          district: string | null
          featured: boolean
          hours: string | null
          icon: string | null
          id: string
          logo_url: string | null
          name: string
          owner_id: string | null
          payment_methods: string[] | null
          rejection_reason: string | null
          return_policy: string | null
          slug: string
          sort_order: number
          status: string
          submitted_at: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          banner_url?: string | null
          category?: string | null
          city?: string | null
          color?: string | null
          created_at?: string
          delivery_info?: string | null
          description?: string | null
          district?: string | null
          featured?: boolean
          hours?: string | null
          icon?: string | null
          id?: string
          logo_url?: string | null
          name: string
          owner_id?: string | null
          payment_methods?: string[] | null
          rejection_reason?: string | null
          return_policy?: string | null
          slug: string
          sort_order?: number
          status?: string
          submitted_at?: string | null
          whatsapp?: string | null
        }
        Update: {
          active?: boolean
          banner_url?: string | null
          category?: string | null
          city?: string | null
          color?: string | null
          created_at?: string
          delivery_info?: string | null
          description?: string | null
          district?: string | null
          featured?: boolean
          hours?: string | null
          icon?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string | null
          payment_methods?: string[] | null
          rejection_reason?: string | null
          return_policy?: string | null
          slug?: string
          sort_order?: number
          status?: string
          submitted_at?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversation_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_messages: {
        Row: {
          body: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          image_path: string | null
          reply_to_message_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          image_path?: string | null
          reply_to_message_id?: string | null
          sender_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          image_path?: string | null
          reply_to_message_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_messages_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "community_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_read_state: {
        Row: {
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_read_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_reports: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reason: string
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reason: string
          reporter_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reason?: string
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "community_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_charter: {
        Row: {
          accepted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_charter_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_pins: {
        Row: {
          created_at: string
          message_id: string
          pinned_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          pinned_by: string
        }
        Update: {
          created_at?: string
          message_id?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "community_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_pins_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_settings: {
        Row: {
          announcements_only: boolean
          id: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          announcements_only?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          announcements_only?: boolean
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      community_suspensions: {
        Row: {
          reason: string | null
          suspended_at: string
          suspended_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          reason?: string | null
          suspended_at?: string
          suspended_by: string
          user_id: string
        }
        Update: {
          reason?: string | null
          suspended_at?: string
          suspended_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_suspensions_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_suspensions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      },
      codes_parrainage: {
        Row: {
          code: string | null
          created_at: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      commande_items: {
        Row: {
          commande_id: string | null
          id: string
          nom_produit: string | null
          prix_unitaire: number
          product_id: string | null
          quantite: number
        }
        ComputedFields: never
        Insert: {
          commande_id?: string | null
          id?: string
          nom_produit?: string | null
          prix_unitaire?: number
          product_id?: string | null
          quantite?: number
        }
        Update: {
          commande_id?: string | null
          id?: string
          nom_produit?: string | null
          prix_unitaire?: number
          product_id?: string | null
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "commande_items_commande_id_fkey"
            columns: ["commande_id"]
            isOneToOne: false
            referencedRelation: "commandes"
            referencedColumns: ["id"]
          },
        ]
      }
      commandes: {
        Row: {
          acheteur_id: string | null
          boutique_id: string | null
          commission: number
          created_at: string
          id: string
          moyen_paiement: string | null
          net_vendeur: number
          paye_le: string | null
          reference: string | null
          statut: string
          total: number
        }
        ComputedFields: never
        Insert: {
          acheteur_id?: string | null
          boutique_id?: string | null
          commission?: number
          created_at?: string
          id?: string
          moyen_paiement?: string | null
          net_vendeur?: number
          paye_le?: string | null
          reference?: string | null
          statut?: string
          total?: number
        }
        Update: {
          acheteur_id?: string | null
          boutique_id?: string | null
          commission?: number
          created_at?: string
          id?: string
          moyen_paiement?: string | null
          net_vendeur?: number
          paye_le?: string | null
          reference?: string | null
          statut?: string
          total?: number
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          product_id: string | null
          shop_id: string | null
          user_a_id: string
          user_b_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          product_id?: string | null
          shop_id?: string | null
          user_a_id: string
          user_b_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          product_id?: string | null
          shop_id?: string | null
          user_a_id?: string
          user_b_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "boutiques"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_a_id_fkey"
            columns: ["user_a_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_b_id_fkey"
            columns: ["user_b_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
          {
            foreignKeyName: "cours_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations_publiques"
            referencedColumns: ["id"]
          },
        ]
      }
      formation_orders: {
        Row: {
          amount: number
          created_at: string
          formation_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          formation_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          formation_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "formation_orders_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formation_orders_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations_publiques"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formation_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      formation_payments: {
        Row: {
          access_token: string
          amount: number
          buyer_id: string
          checkout_url: string | null
          created_at: string
          formation_id: string
          id: string
          idempotency_key: string
          paid_at: string | null
          phone: string
          provider_payment_id: string | null
          raw: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          amount: number
          buyer_id: string
          checkout_url?: string | null
          created_at?: string
          formation_id: string
          id?: string
          idempotency_key?: string
          paid_at?: string | null
          phone: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
        }
        Update: {
          access_token?: string
          amount?: number
          buyer_id?: string
          checkout_url?: string | null
          created_at?: string
          formation_id?: string
          id?: string
          idempotency_key?: string
          paid_at?: string | null
          phone?: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "formation_payments_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "formation_payments_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
        ]
      },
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
        ComputedFields: never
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
      identity_verifications: {
        Row: {
          activity_path: string | null
          consent: boolean
          consent_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          doc_back_path: string | null
          doc_path: string
          doc_type: string
          id: string
          reason: string | null
          selfie_path: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_path?: string | null
          consent?: boolean
          consent_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          doc_back_path?: string | null
          doc_path: string
          doc_type: string
          id?: string
          reason?: string | null
          selfie_path: string
          status?: string
          user_id: string
        }
        Update: {
          activity_path?: string | null
          consent?: boolean
          consent_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          doc_back_path?: string | null
          doc_path?: string
          doc_type?: string
          id?: string
          reason?: string | null
          selfie_path?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "identity_verifications_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "identity_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          email_hash: string
          failed_attempts: number
          first_failed_at: string
          id: string
          ip_hash: string
          locked_until: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email_hash: string
          failed_attempts?: number
          first_failed_at?: string
          id?: string
          ip_hash: string
          locked_until?: string | null
          updated_at?: string
        }
        Update: {
          email_hash?: string
          failed_attempts?: number
          first_failed_at?: string
          id?: string
          ip_hash?: string
          locked_until?: string | null
          updated_at?: string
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
        ComputedFields: never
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
          delivery: Json | null
          delivery_fee: number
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
        ComputedFields: never
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          delivery?: Json | null
          delivery_fee?: number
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
          delivery?: Json | null
          delivery_fee?: number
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
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      paiements_externes: {
        Row: {
          confirme_le: string | null
          created_at: string
          devise: string
          fournisseur: string | null
          id: string
          montant_attendu: number | null
          montant_recu: number | null
          motif: string | null
          reference_fournisseur: string | null
          statut: string
          user_id: string | null
          webhook_brut: Json | null
        }
        ComputedFields: never
        Insert: {
          confirme_le?: string | null
          created_at?: string
          devise?: string
          fournisseur?: string | null
          id?: string
          montant_attendu?: number | null
          montant_recu?: number | null
          motif?: string | null
          reference_fournisseur?: string | null
          statut?: string
          user_id?: string | null
          webhook_brut?: Json | null
        }
        Update: {
          confirme_le?: string | null
          created_at?: string
          devise?: string
          fournisseur?: string | null
          id?: string
          montant_attendu?: number | null
          montant_recu?: number | null
          motif?: string | null
          reference_fournisseur?: string | null
          statut?: string
          user_id?: string | null
          webhook_brut?: Json | null
        }
        Relationships: []
      }
      panier_items: {
        Row: {
          created_at: string
          id: string
          product_id: string | null
          quantite: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id?: string | null
          quantite?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string | null
          quantite?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      parrainages: {
        Row: {
          created_at: string
          filleul_id: string | null
          id: string
          parrain_id: string | null
          recompense: number
          statut: string
          valide_le: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filleul_id?: string | null
          id?: string
          parrain_id?: string | null
          recompense?: number
          statut?: string
          valide_le?: string | null
        }
        Update: {
          created_at?: string
          filleul_id?: string | null
          id?: string
          parrain_id?: string | null
          recompense?: number
          statut?: string
          valide_le?: string | null
        }
        Relationships: []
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
        ComputedFields: never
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
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      portefeuille_mouvements: {
        Row: {
          created_at: string
          description: string | null
          id: string
          montant: number
          reference_id: string | null
          type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          montant?: number
          reference_id?: string | null
          type?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          montant?: number
          reference_id?: string | null
          type?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      product_payments: {
        Row: {
          access_token: string
          amount: number
          buyer_id: string | null
          checkout_url: string | null
          created_at: string
          delivery: Json | null
          delivery_fee: number
          guest_name: string | null
          id: string
          idempotency_key: string
          order_id: string | null
          paid_at: string | null
          phone: string
          product_id: string
          provider_payment_id: string | null
          raw: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          amount: number
          buyer_id?: string | null
          checkout_url?: string | null
          created_at?: string
          delivery?: Json | null
          delivery_fee?: number
          guest_name?: string | null
          id?: string
          idempotency_key?: string
          order_id?: string | null
          paid_at?: string | null
          phone: string
          product_id: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
        }
        Update: {
          access_token?: string
          amount?: number
          buyer_id?: string | null
          checkout_url?: string | null
          created_at?: string
          delivery?: Json | null
          delivery_fee?: number
          guest_name?: string | null
          id?: string
          idempotency_key?: string
          order_id?: string | null
          paid_at?: string | null
          phone?: string
          product_id?: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_payments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_payments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_payments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      product_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          author_id: string
          created_at: string
          id: string
          product_id: string
          question: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          author_id: string
          created_at?: string
          id?: string
          product_id: string
          question: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          author_id?: string
          created_at?: string
          id?: string
          product_id?: string
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_questions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_questions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_questions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          boutique_id: string | null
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
          product_type: string
          rejection_reason: string | null
          sales_count: number
          seller_id: string
          slug: string | null
          status: Database["public"]["Enums"]["product_status"]
          stock_qty: number | null
          title: string
          updated_at: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          boutique_id?: string | null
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
          product_type?: string
          rejection_reason?: string | null
          sales_count?: number
          seller_id: string
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock_qty?: number | null
          title: string
          updated_at?: string
          views_count?: number
        }
        Update: {
          boutique_id?: string | null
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
          product_type?: string
          rejection_reason?: string | null
          sales_count?: number
          seller_id?: string
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock_qty?: number | null
          title?: string
          updated_at?: string
          views_count?: number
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
          badge_verified: boolean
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
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          badge_verified?: boolean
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
          badge_verified?: boolean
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
        ComputedFields: never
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
          {
            foreignKeyName: "progressions_formations_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations_publiques"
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
        ComputedFields: never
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
      push_abonnements: {
        Row: {
          appareil: string | null
          auth: string | null
          created_at: string
          endpoint: string | null
          id: string
          p256dh: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          appareil?: string | null
          auth?: string | null
          created_at?: string
          endpoint?: string | null
          id?: string
          p256dh?: string | null
          user_id?: string | null
        }
        Update: {
          appareil?: string | null
          auth?: string | null
          created_at?: string
          endpoint?: string | null
          id?: string
          p256dh?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      push_deliveries: {
        Row: {
          completed_at: string | null
          created_at: string
          delivery_token: string
          notification_id: string
          sent_count: number
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          delivery_token?: string
          notification_id: string
          sent_count?: number
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          delivery_token?: string
          notification_id?: string
          sent_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      push_envois_logs: {
        Row: {
          code_reponse: number | null
          created_at: string
          erreur_detail: string | null
          id: string
          message: string
          notification_id: string | null
          statut: string
          titre: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code_reponse?: number | null
          created_at?: string
          erreur_detail?: string | null
          id?: string
          message: string
          notification_id?: string | null
          statut: string
          titre: string
          user_id?: string | null
        }
        Update: {
          code_reponse?: number | null
          created_at?: string
          erreur_detail?: string | null
          id?: string
          message?: string
          notification_id?: string | null
          statut?: string
          titre?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_envois_logs_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_scans: {
        Row: {
          admin_id: string | null
          boutique_id: string | null
          code: string | null
          created_at: string
          id: string
          resultat: string | null
          role_scanneur: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          boutique_id?: string | null
          code?: string | null
          created_at?: string
          id?: string
          resultat?: string | null
          role_scanneur?: string | null
        }
        Update: {
          admin_id?: string | null
          boutique_id?: string | null
          code?: string | null
          created_at?: string
          id?: string
          resultat?: string | null
          role_scanneur?: string | null
        }
        Relationships: []
      }
      qr_utilisateurs: {
        Row: {
          code: string | null
          created_at: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          user_id?: string | null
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
        ComputedFields: never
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
      retraits: {
        Row: {
          created_at: string
          id: string
          montant: number
          moyen_paiement: string | null
          note_admin: string | null
          numero: string | null
          statut: string
          traite_le: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          montant?: number
          moyen_paiement?: string | null
          note_admin?: string | null
          numero?: string | null
          statut?: string
          traite_le?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          montant?: number
          moyen_paiement?: string | null
          note_admin?: string | null
          numero?: string | null
          statut?: string
          traite_le?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      saspay_payments: {
        Row: {
          amount: number
          checkout_url: string | null
          created_at: string
          credited_at: string | null
          id: string
          idempotency_key: string
          network: string
          phone: string
          provider_payment_id: string | null
          raw: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          checkout_url?: string | null
          created_at?: string
          credited_at?: string | null
          id?: string
          idempotency_key: string
          network?: string
          phone: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          checkout_url?: string | null
          created_at?: string
          credited_at?: string | null
          id?: string
          idempotency_key?: string
          network?: string
          phone?: string
          provider_payment_id?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      signalements: {
        Row: {
          created_at: string
          details: string | null
          id: string
          motif: string | null
          product_id: string | null
          statut: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          motif?: string | null
          product_id?: string | null
          statut?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          motif?: string | null
          product_id?: string | null
          statut?: string
          user_id?: string | null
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
          badges: NonNullable<Json>
          level: string
          total_earned: number
          total_sales: number
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          active_referrals?: number
          badges?: NonNullable<Json>
          level?: string
          total_earned?: number
          total_sales?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          active_referrals?: number
          badges?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
      withdrawal_pins: {
        Row: {
          failed_attempts: number
          locked_until: string | null
          pin_hash: string
          transfer_failed_attempts: number
          transfer_locked_until: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          failed_attempts?: number
          locked_until?: string | null
          pin_hash: string
          transfer_failed_attempts?: number
          transfer_locked_until?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          failed_attempts?: number
          locked_until?: string | null
          pin_hash?: string
          transfer_failed_attempts?: number
          transfer_locked_until?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawal_pins_user_id_fkey"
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
          completed_at: string | null
          country: string
          created_at: string
          currency: string
          destination: string
          failure_reason: string | null
          fee_amount: number
          id: string
          idempotency_key: string
          method: string
          net_amount: number | null
          note: string | null
          provider_payout_id: string | null
          provider_status: string | null
          provider_verification: Json | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          country?: string
          created_at?: string
          currency?: string
          destination: string
          failure_reason?: string | null
          fee_amount?: number
          id?: string
          idempotency_key?: string
          method: string
          net_amount?: number | null
          note?: string | null
          provider_payout_id?: string | null
          provider_status?: string | null
          provider_verification?: Json | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          country?: string
          created_at?: string
          currency?: string
          destination?: string
          failure_reason?: string | null
          fee_amount?: number
          id?: string
          idempotency_key?: string
          method?: string
          net_amount?: number | null
          note?: string | null
          provider_payout_id?: string | null
          provider_status?: string | null
          provider_verification?: Json | null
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
      conversation_overview: {
        Row: {
          created_at: string | null
          id: string | null
          last_message: string | null
          last_message_at: string | null
          other_user_id: string | null
          product_id: string | null
          shop_id: string | null
          unread_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          last_message?: never
          last_message_at?: string | null
          other_user_id?: never
          product_id?: string | null
          shop_id?: string | null
          unread_count?: never
        }
        Update: {
          created_at?: string | null
          id?: string | null
          last_message?: never
          last_message_at?: string | null
          other_user_id?: never
          product_id?: string | null
          shop_id?: string | null
          unread_count?: never
        }
        Relationships: [
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_publics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "public_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "boutiques"
            referencedColumns: ["id"]
          },
        ]
      }
      formations_publiques: {
        Row: {
          categorie: string | null
          countdown_end: string | null
          cover_url: string | null
          created_at: string | null
          creator_id: string | null
          description: string | null
          description_courte: string | null
          duree_estimee: string | null
          gratuite: boolean | null
          id: string | null
          langue: string | null
          niveau: string | null
          prix: number | null
          prix_promo: number | null
          reference: string | null
          statut: string | null
          titre: string | null
          type_fichier: string | null
          ventes: number | null
          vues: number | null
        }
        ComputedFields: never
        Insert: {
          categorie?: string | null
          countdown_end?: string | null
          cover_url?: string | null
          created_at?: string | null
          creator_id?: string | null
          description?: string | null
          description_courte?: string | null
          duree_estimee?: string | null
          gratuite?: boolean | null
          id?: string | null
          langue?: string | null
          niveau?: string | null
          prix?: number | null
          prix_promo?: number | null
          reference?: string | null
          statut?: string | null
          titre?: string | null
          type_fichier?: string | null
          ventes?: number | null
          vues?: number | null
        }
        Update: {
          categorie?: string | null
          countdown_end?: string | null
          cover_url?: string | null
          created_at?: string | null
          creator_id?: string | null
          description?: string | null
          description_courte?: string | null
          duree_estimee?: string | null
          gratuite?: boolean | null
          id?: string | null
          langue?: string | null
          niveau?: string | null
          prix?: number | null
          prix_promo?: number | null
          reference?: string | null
          statut?: string | null
          titre?: string | null
          type_fichier?: string | null
          ventes?: number | null
          vues?: number | null
        }
        Relationships: []
      }
      products_publics: {
        Row: {
          boutique_id: string | null
          category: string | null
          created_at: string | null
          currency: string | null
          delegated_commission_pct: number | null
          description: string | null
          featured: boolean | null
          id: string | null
          image_url: string | null
          images: string[] | null
          price: number | null
          product_type: string | null
          rejection_reason: string | null
          sales_count: number | null
          seller_id: string | null
          slug: string | null
          status: Database["public"]["Enums"]["product_status"] | null
          stock_qty: number | null
          title: string | null
          updated_at: string | null
          views_count: number | null
        }
        ComputedFields: never
        Insert: {
          boutique_id?: string | null
          category?: string | null
          created_at?: string | null
          currency?: string | null
          delegated_commission_pct?: number | null
          description?: string | null
          featured?: boolean | null
          id?: string | null
          image_url?: string | null
          images?: string[] | null
          price?: number | null
          product_type?: string | null
          rejection_reason?: string | null
          sales_count?: number | null
          seller_id?: string | null
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"] | null
          title?: string | null
          updated_at?: string | null
          views_count?: number | null
        }
        Update: {
          boutique_id?: string | null
          category?: string | null
          created_at?: string | null
          currency?: string | null
          delegated_commission_pct?: number | null
          description?: string | null
          featured?: boolean | null
          id?: string | null
          image_url?: string | null
          images?: string[] | null
          price?: number | null
          product_type?: string | null
          rejection_reason?: string | null
          sales_count?: number | null
          seller_id?: string | null
          slug?: string | null
          status?: Database["public"]["Enums"]["product_status"] | null
          title?: string | null
          updated_at?: string | null
          views_count?: number | null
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
      public_catalog: {
        Row: {
          boutique_id: string | null
          category: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          featured: boolean | null
          id: string | null
          image_url: string | null
          price: number | null
          sales_count: number | null
          seller_id: string | null
          slug: string | null
          status: Database["public"]["Enums"]["product_status"] | null
          title: string | null
        }
        ComputedFields: never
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
      treasury_summary: {
        Row: {
          commission_activations: number | null
          commission_formations: number | null
          commission_merchants: number | null
          commission_products: number | null
          commission_total: number | null
          commission_transfers: number | null
          commission_withdrawals: number | null
          pending_payments: number | null
          pending_withdrawals: number | null
          total_deposits: number | null
          total_user_balances: number | null
          total_users: number | null
          total_withdrawals: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_adjust_balance: {
        Args: { _delta: number; _reason: string; _user_id: string }
        Returns: Json
      }
      admin_send_notification: {
        Args: {
          _audience: string
          _body?: string
          _link?: string
          _title?: string
          _type?: string
          _user_id?: string
        }
        Returns: number
      }
      ads_rate_limit: {
        Args: { _max: number; _name: string }
        Returns: undefined
      }
      ajouter_au_panier: {
        Args: { p_product: string; p_qte?: number }
        Returns: undefined
      }
      approve_payment: { Args: { _payment_id: string }; Returns: Json }
      approve_payment_with_token: {
        Args: { _payment_id: string }
        Returns: Json
      }
      approve_withdrawal: { Args: { _id: string }; Returns: Json }
      buy_formation: { Args: { _formation_id: string }; Returns: Json }
      check_login_allowed: {
        Args: { _email: string; _ip: string }
        Returns: Json
      }
      complete_activation_payment: {
        Args: { _id: string; _provider_tx?: Json }
        Returns: Json
      }
      complete_formation_payment: { Args: { _id: string }; Returns: Json }
      complete_product_payment: { Args: { _id: string }; Returns: Json }
      complete_saspay_withdrawal: {
        Args: { _id: string; _provider_id: string; _verification: Json }
        Returns: Json
      }
      checkout_cart: {
        Args: { _delivery?: Json; _items: Json }
        Returns: Json
      }
      count_my_community_unread: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      count_my_unread_messages: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      credit_saspay_payment: { Args: { _id: string }; Returns: Json }
      decide_account_validation: {
        Args: { _approve: boolean; _reason?: string; _user_id: string }
        Returns: Json
      }
      decide_identity_verification: {
        Args: { _decision: string; _reason?: string; _verification_id: string }
        Returns: Json
      }
      decide_shop_validation: {
        Args: { _decision: string; _reason?: string; _shop_id: string }
        Returns: Json
      }
      delivery_fee_for: { Args: { _city: string }; Returns: number }
      demander_retrait: {
        Args: { p_montant: number; p_moyen: string; p_numero: string }
        Returns: Json
      }
      enregistrer_parrainage: { Args: { p_code: string }; Returns: boolean }
      enregistrer_push_abonnement: {
        Args: {
          p_appareil?: string
          p_auth: string
          p_endpoint: string
          p_p256dh: string
        }
        Returns: Json
      }
      ensure_member_boutique: { Args: { _user_id: string }; Returns: string }
      ensure_my_boutique: { Args: Record<PropertyKey, never>; Returns: string }
      est_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      fail_activation_payment: {
        Args: { _id: string; _provider_status?: string }
        Returns: undefined
      }
      fail_saspay_withdrawal: {
        Args: { _id: string; _provider_status?: string; _reason: string }
        Returns: Json
      }
      get_commission_journal: {
        Args: { _limit?: number }
        Returns: {
          ads_share: number
          brut: number
          created_at: string
          member_id: string
          member_label: string
          source: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      get_public_member_profiles: { Args: { _ids: string[] }; Returns: Json }
      get_member_public_profiles: { Args: { _ids: string[] }; Returns: Json }
      get_community_member_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      increment_product_view: { Args: { _id: string }; Returns: undefined }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_phone_taken: { Args: { _phone: string }; Returns: boolean }
      lookup_ads_member: { Args: { _identifier: string }; Returns: Json }
      marquer_commande_remise: { Args: { p_code: string }; Returns: Json }
      mes_boutiques_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      mon_solde: { Args: Record<PropertyKey, never>; Returns: number }
      notifier_admin: {
        Args: {
          p_lien: string
          p_message: string
          p_titre: string
          p_type: string
        }
        Returns: undefined
      }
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
      obtenir_mon_code: { Args: Record<PropertyKey, never>; Returns: string }
      obtenir_mon_qr: { Args: Record<PropertyKey, never>; Returns: string }
      open_conversation_with_user: {
        Args: { _other_user: string; _product_id?: string; _shop_id?: string }
        Returns: string
      }
      record_login_failure: {
        Args: { _email: string; _ip: string }
        Returns: Json
      }
      record_login_success: {
        Args: { _email: string; _ip: string }
        Returns: Json
      }
      record_sale:
        | {
            Args: { _product_id: string; _reseller_id?: string }
            Returns: Json
          }
        | {
            Args: {
              _delivery?: Json
              _product_id: string
              _reseller_id?: string
            }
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
      request_saspay_withdrawal: {
        Args: {
          _amount: number
          _country: string
          _destination: string
          _method: string
          _pin: string
          _request_id: string
        }
        Returns: Json
      }
      request_withdrawal: {
        Args: { _amount: number; _destination: string; _method: string }
        Returns: Json
      }
      save_my_shop_draft: { Args: { _data: Json }; Returns: Json }
      set_withdrawal_pin: {
        Args: { _current_pin?: string; _new_pin: string }
        Returns: Json
      }
      submit_identity_verification: {
        Args: {
          _activity_path?: string
          _consent?: boolean
          _doc_back_path?: string
          _doc_path: string
          _doc_type: string
          _selfie_path: string
        }
        Returns: string
      }
      submit_my_shop_for_validation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      supprimer_push_abonnement: { Args: { p_endpoint: string }; Returns: Json }
      traiter_retrait: {
        Args: { p_decision: string; p_id: string; p_note?: string }
        Returns: Json
      }
      transfer_funds: {
        Args: { _amount: number; _recipient: string }
        Returns: Json
      }
      transfer_funds_secure: {
        Args: { _amount: number; _pin: string; _to_member: string }
        Returns: Json
      }
      verifier_qr: { Args: { p_code: string }; Returns: Json }
      verifier_qr_vendeur: { Args: { p_code: string }; Returns: Json }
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
        | "purchase"
        | "transfer"
        | "formation"
        | "formation_sale"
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
        "purchase",
        "transfer",
        "formation",
        "formation_sale",
      ],
      withdrawal_status: ["pending", "processing", "approved", "rejected"],
    },
  },
} as const
