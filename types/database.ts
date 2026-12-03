export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      ads: {
        Row: {
          id: string
          company_name: string
          contact_info: string | null
          contact_email: string | null
          contact_phone: string | null
          image_url: string
          media_type: "image" | "video"
          click_url: string
          submission_code: string
          start_date: string
          end_date: string
          is_active: boolean
          ad_status: "pending" | "approved" | "denied"
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          company_name: string
          contact_info?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          image_url: string
          media_type?: "image" | "video"
          click_url: string
          submission_code?: string
          start_date: string
          end_date: string
          is_active?: boolean
          ad_status?: "pending" | "approved" | "denied"
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["ads"]["Insert"]>
        Relationships: []
      }
      ad_clicks: {
        Row: {
          ad_id: string
          clicked_at: string
          destination_url: string
          id: string
          referrer: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          ad_id: string
          clicked_at?: string
          destination_url: string
          id?: string
          referrer?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["ad_clicks"]["Insert"]>
        Relationships: []
      }
      admin_audit_events: {
        Row: {
          action: string
          actor_profile_id: string | null
          actor_role: Extract<Database["public"]["Enums"]["app_role"], "admin" | "shelter_admin">
          created_at: string
          id: string
          metadata: Json
          shelter_id: string | null
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          action: string
          actor_profile_id?: string | null
          actor_role: Extract<Database["public"]["Enums"]["app_role"], "admin" | "shelter_admin">
          created_at?: string
          id?: string
          metadata?: Json
          shelter_id?: string | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["admin_audit_events"]["Insert"]>
        Relationships: []
      }
      adopters: {
        Row: {
          address_line: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          district: string | null
          email: string | null
          first_name: string | null
          government_id_number: string | null
          id: string
          id_passport_url: string | null
          last_name: string | null
          occupation: string | null
          phone_number: string | null
          postal_code: string | null
          profile_id: string
          province: string | null
          subdistrict: string | null
          verification_reviewed_at: string | null
          verification_status: Database["public"]["Enums"]["adopter_verification_status"]
          verification_submitted_at: string | null
          updated_at: string
        }
        Insert: {
          address_line?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          district?: string | null
          email?: string | null
          first_name?: string | null
          government_id_number?: string | null
          id?: string
          id_passport_url?: string | null
          last_name?: string | null
          occupation?: string | null
          phone_number?: string | null
          postal_code?: string | null
          profile_id: string
          province?: string | null
          subdistrict?: string | null
          verification_reviewed_at?: string | null
          verification_status?: Database["public"]["Enums"]["adopter_verification_status"]
          verification_submitted_at?: string | null
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["adopters"]["Insert"]>
        Relationships: []
      }
      adopter_documents: {
        Row: {
          adopter_id: string
          bucket_id: string
          created_at: string
          document_type: Database["public"]["Enums"]["adopter_document_type"]
          id: string
          mime_type: string | null
          original_file_name: string | null
          storage_path: string
        }
        Insert: {
          adopter_id: string
          bucket_id?: string
          created_at?: string
          document_type: Database["public"]["Enums"]["adopter_document_type"]
          id?: string
          mime_type?: string | null
          original_file_name?: string | null
          storage_path: string
        }
        Update: Partial<Database["public"]["Tables"]["adopter_documents"]["Insert"]>
        Relationships: []
      }
      adopter_preferences: {
        Row: {
          adopter_id: string
          created_at: string
          filter_answers: Json
          filter_summary: string | null
          good_with_cats: boolean | null
          good_with_dogs: boolean | null
          good_with_kids: boolean | null
          notes: string | null
          preferred_affection_styles: string[]
          preferred_age_max_months: number | null
          preferred_age_min_months: number | null
          preferred_breeds: string[]
          preferred_energy_level: Database["public"]["Enums"]["dog_energy_level"] | null
          preferred_people_friendliness: string[]
          preferred_protectiveness: string[]
          preferred_size: Database["public"]["Enums"]["dog_size"] | null
          preferred_special_needs: string[]
          preferred_training_preferences: string[]
          updated_at: string
        }
        Insert: {
          adopter_id: string
          created_at?: string
          filter_answers?: Json
          filter_summary?: string | null
          good_with_cats?: boolean | null
          good_with_dogs?: boolean | null
          good_with_kids?: boolean | null
          notes?: string | null
          preferred_affection_styles?: string[]
          preferred_age_max_months?: number | null
          preferred_age_min_months?: number | null
          preferred_breeds?: string[]
          preferred_energy_level?: Database["public"]["Enums"]["dog_energy_level"] | null
          preferred_people_friendliness?: string[]
          preferred_protectiveness?: string[]
          preferred_size?: Database["public"]["Enums"]["dog_size"] | null
          preferred_special_needs?: string[]
          preferred_training_preferences?: string[]
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["adopter_preferences"]["Insert"]>
        Relationships: []
      }
      adopter_profiles: {
        Row: {
          adopter_id: string
          adoption_reason: string | null
          agreement_accepted: boolean
          behavior_response: string | null
          bonding_plan: Json
          completed_at: string | null
          created_at: string
          current_pets: string | null
          daily_time_available: string | null
          dog_experience: string | null
          emergency_plan: string | null
          financial_preparedness: string | null
          had_pets_before: boolean | null
          home_ownership: string | null
          household_allergies: string | null
          household_member_count: number | null
          housing_type: string | null
          landlord_permission: string | null
          other_pets: Json
          patience_awareness: string | null
          rescue_dog_experience: string | null
          trauma_response: string | null
          travel_plan: string | null
          updated_at: string
          yard_space: string | null
        }
        Insert: {
          adopter_id: string
          adoption_reason?: string | null
          agreement_accepted?: boolean
          behavior_response?: string | null
          bonding_plan?: Json
          completed_at?: string | null
          created_at?: string
          current_pets?: string | null
          daily_time_available?: string | null
          dog_experience?: string | null
          emergency_plan?: string | null
          financial_preparedness?: string | null
          had_pets_before?: boolean | null
          home_ownership?: string | null
          household_allergies?: string | null
          household_member_count?: number | null
          housing_type?: string | null
          landlord_permission?: string | null
          other_pets?: Json
          patience_awareness?: string | null
          rescue_dog_experience?: string | null
          trauma_response?: string | null
          travel_plan?: string | null
          updated_at?: string
          yard_space?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["adopter_profiles"]["Insert"]>
        Relationships: []
      }
      appointments: {
        Row: {
          adopter_id: string
          application_id: string | null
          appointment_date: string
          appointment_time: string
          booking_code: string
          check_in_note: string | null
          check_in_token_hash: string | null
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          dog_id: string | null
          id: string
          priority_visit: boolean
          shelter_id: string
          shelter_note: string | null
          status: Database["public"]["Enums"]["appointment_status"]
          subscription_tier_at_booking: "free" | "standard" | "premium"
          updated_at: string
          visitor_note: string | null
        }
        Insert: {
          adopter_id: string
          application_id?: string | null
          appointment_date: string
          appointment_time: string
          booking_code: string
          check_in_note?: string | null
          check_in_token_hash?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          dog_id?: string | null
          id?: string
          priority_visit?: boolean
          shelter_id: string
          shelter_note?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          subscription_tier_at_booking?: "free" | "standard" | "premium"
          updated_at?: string
          visitor_note?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["appointments"]["Insert"]>
        Relationships: []
      }
      billing_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          last_payment_at: string | null
          last_payment_failed_at: string | null
          last_provider_event_created_at: string | null
          latest_invoice_id: string | null
          provider: "stripe"
          provider_customer_id: string | null
          provider_price_id: string | null
          provider_subscription_id: string | null
          status: string
          tier: "free" | "standard" | "premium"
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          last_payment_at?: string | null
          last_payment_failed_at?: string | null
          last_provider_event_created_at?: string | null
          latest_invoice_id?: string | null
          provider?: "stripe"
          provider_customer_id?: string | null
          provider_price_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          tier?: "free" | "standard" | "premium"
          updated_at?: string
          user_id: string
        }
        Update: Partial<Database["public"]["Tables"]["billing_subscriptions"]["Insert"]>
        Relationships: []
      }
      appointment_messages: {
        Row: {
          adopter_id: string
          appointment_id: string
          attachment_name: string | null
          attachment_storage_path: string | null
          attachment_type: string | null
          attachment_url: string | null
          body: string
          created_at: string
          id: string
          read_by_adopter_at: string | null
          read_by_shelter_at: string | null
          sender_label: string | null
          sender_role: "adopter" | "shelter" | "system"
          shelter_id: string
        }
        Insert: {
          adopter_id: string
          appointment_id: string
          attachment_name?: string | null
          attachment_storage_path?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          body: string
          created_at?: string
          id?: string
          read_by_adopter_at?: string | null
          read_by_shelter_at?: string | null
          sender_label?: string | null
          sender_role: "adopter" | "shelter" | "system"
          shelter_id: string
        }
        Update: Partial<Database["public"]["Tables"]["appointment_messages"]["Insert"]>
        Relationships: []
      }
      dog_care_documents: {
        Row: {
          adopter_id: string | null
          bucket_id: string | null
          document_type: Database["public"]["Enums"]["dog_care_document_type"]
          dog_id: string
          file_url: string | null
          id: string
          shelter_id: string
          storage_path: string | null
          title: string
          uploaded_at: string
          uploaded_by: string | null
          visibility: Database["public"]["Enums"]["dog_care_document_visibility"]
        }
        Insert: {
          adopter_id?: string | null
          bucket_id?: string | null
          document_type?: Database["public"]["Enums"]["dog_care_document_type"]
          dog_id: string
          file_url?: string | null
          id?: string
          shelter_id: string
          storage_path?: string | null
          title: string
          uploaded_at?: string
          uploaded_by?: string | null
          visibility?: Database["public"]["Enums"]["dog_care_document_visibility"]
        }
        Update: Partial<Database["public"]["Tables"]["dog_care_documents"]["Insert"]>
        Relationships: []
      }
      dog_care_records: {
        Row: {
          adopter_id: string | null
          allergies: string | null
          created_at: string
          dog_id: string
          id: string
          last_updated_by: string | null
          last_vet_check_date: string | null
          medical_notes: string | null
          medications: string | null
          next_vet_check_due_date: string | null
          shelter_id: string
          special_needs_notes: string | null
          updated_at: string
          vaccination_status: Database["public"]["Enums"]["dog_vaccination_status"]
        }
        Insert: {
          adopter_id?: string | null
          allergies?: string | null
          created_at?: string
          dog_id: string
          id?: string
          last_updated_by?: string | null
          last_vet_check_date?: string | null
          medical_notes?: string | null
          medications?: string | null
          next_vet_check_due_date?: string | null
          shelter_id: string
          special_needs_notes?: string | null
          updated_at?: string
          vaccination_status?: Database["public"]["Enums"]["dog_vaccination_status"]
        }
        Update: Partial<Database["public"]["Tables"]["dog_care_records"]["Insert"]>
        Relationships: []
      }
      dog_care_timeline_events: {
        Row: {
          adopter_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          dog_id: string
          event_date: string | null
          event_type: Database["public"]["Enums"]["dog_care_event_type"]
          id: string
          shelter_id: string
          title: string
        }
        Insert: {
          adopter_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          dog_id: string
          event_date?: string | null
          event_type?: Database["public"]["Enums"]["dog_care_event_type"]
          id?: string
          shelter_id: string
          title: string
        }
        Update: Partial<Database["public"]["Tables"]["dog_care_timeline_events"]["Insert"]>
        Relationships: []
      }
      dog_photos: {
        Row: {
          created_at: string
          dog_id: string
          id: string
          is_cover: boolean
          public_url: string | null
          sort_order: number
          storage_path: string
        }
        Insert: {
          created_at?: string
          dog_id: string
          id?: string
          is_cover?: boolean
          public_url?: string | null
          sort_order?: number
          storage_path: string
        }
        Update: Partial<Database["public"]["Tables"]["dog_photos"]["Insert"]>
        Relationships: []
      }
      dog_traits: {
        Row: {
          created_at: string
          dog_id: string
          id: string
          trait_type: string
          trait_value: string
        }
        Insert: {
          created_at?: string
          dog_id: string
          id?: string
          trait_type: string
          trait_value: string
        }
        Update: Partial<Database["public"]["Tables"]["dog_traits"]["Insert"]>
        Relationships: []
      }
      dog_vaccination_records: {
        Row: {
          administered_on: string | null
          adopter_id: string | null
          created_at: string
          created_by: string | null
          document_id: string | null
          dog_id: string
          due_on: string | null
          id: string
          notes: string | null
          provider_name: string | null
          shelter_id: string
          updated_at: string
          vaccine_name: string
          verification_status: Database["public"]["Enums"]["dog_vaccination_verification_status"]
        }
        Insert: {
          administered_on?: string | null
          adopter_id?: string | null
          created_at?: string
          created_by?: string | null
          document_id?: string | null
          dog_id: string
          due_on?: string | null
          id?: string
          notes?: string | null
          provider_name?: string | null
          shelter_id: string
          updated_at?: string
          vaccine_name: string
          verification_status?: Database["public"]["Enums"]["dog_vaccination_verification_status"]
        }
        Update: Partial<Database["public"]["Tables"]["dog_vaccination_records"]["Insert"]>
        Relationships: []
      }
      dogs: {
        Row: {
          adoption_status: Database["public"]["Enums"]["dog_adoption_status"]
          birth_month: string | null
          birth_month_estimated: boolean
          age_months: number | null
          animal_friendly: boolean | null
          background: string | null
          breed: string | null
          created_at: string
          dog_friendly: boolean | null
          energy_level: Database["public"]["Enums"]["dog_energy_level"] | null
          gender: Database["public"]["Enums"]["dog_gender"]
          good_with_cats: boolean | null
          good_with_dogs: boolean | null
          good_with_kids: boolean | null
          house_trained: boolean | null
          human_friendly: boolean | null
          cover_photo_id: string | null
          id: string
          leash_trained: boolean | null
          name: string
          shelter_id: string
          size: Database["public"]["Enums"]["dog_size"] | null
          special_needs: string | null
          sterilized: boolean
          updated_at: string
          weight_kg: number | null
        }
        Insert: {
          adoption_status?: Database["public"]["Enums"]["dog_adoption_status"]
          birth_month?: string | null
          birth_month_estimated?: boolean
          age_months?: number | null
          animal_friendly?: boolean | null
          background?: string | null
          breed?: string | null
          created_at?: string
          dog_friendly?: boolean | null
          energy_level?: Database["public"]["Enums"]["dog_energy_level"] | null
          gender?: Database["public"]["Enums"]["dog_gender"]
          good_with_cats?: boolean | null
          good_with_dogs?: boolean | null
          good_with_kids?: boolean | null
          house_trained?: boolean | null
          human_friendly?: boolean | null
          cover_photo_id?: string | null
          id?: string
          leash_trained?: boolean | null
          name: string
          shelter_id: string
          size?: Database["public"]["Enums"]["dog_size"] | null
          special_needs?: string | null
          sterilized?: boolean
          updated_at?: string
          weight_kg?: number | null
        }
        Update: Partial<Database["public"]["Tables"]["dogs"]["Insert"]>
        Relationships: []
      }
      donation_intents: {
        Row: {
          amount_thb: number
          created_at: string
          dog_id: string
          id: string
          proof_bucket_id: string | null
          proof_mime_type: string | null
          proof_original_file_name: string | null
          proof_storage_path: string | null
          proof_submitted_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          shelter_note: string | null
          shelter_id: string
          status: string
          treat_count: number
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_thb: number
          created_at?: string
          dog_id: string
          id?: string
          proof_bucket_id?: string | null
          proof_mime_type?: string | null
          proof_original_file_name?: string | null
          proof_storage_path?: string | null
          proof_submitted_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          shelter_note?: string | null
          shelter_id: string
          status?: string
          treat_count: number
          updated_at?: string
          user_id: string
        }
        Update: Partial<Database["public"]["Tables"]["donation_intents"]["Insert"]>
        Relationships: []
      }
      pawjai_profile: {
        Row: {
          contact_items: Json
          created_at: string
          hero_slogan: string
          id: string
          mission_body: string
          mission_title: string
          partner_shelters: Json
          updated_at: string
        }
        Insert: {
          contact_items?: Json
          created_at?: string
          hero_slogan?: string
          id?: string
          mission_body?: string
          mission_title?: string
          partner_shelters?: Json
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["pawjai_profile"]["Insert"]>
        Relationships: []
      }
      product_analytics_events: {
        Row: {
          appointment_id: string | null
          created_at: string
          dog_id: string | null
          event_name: "page_view" | "dog_profile_view" | "dog_feed_impression" | "dog_shared" | "feed_session_summary" | "booking_started" | "booking_succeeded" | "booking_failed" | "subscription_limit_prompt" | "subscription_changed"
          id: string
          metadata: Json
          path: string
          session_id: string | null
          user_id: string | null
          visitor_id: string | null
        }
        Insert: {
          appointment_id?: string | null
          created_at?: string
          dog_id?: string | null
          event_name: "page_view" | "dog_profile_view" | "dog_feed_impression" | "dog_shared" | "feed_session_summary" | "booking_started" | "booking_succeeded" | "booking_failed" | "subscription_limit_prompt" | "subscription_changed"
          id?: string
          metadata?: Json
          path: string
          session_id?: string | null
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["product_analytics_events"]["Insert"]>
        Relationships: []
      }
      subscription_audit_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: Json
          new_tier: "free" | "standard" | "premium" | null
          occurred_at: string
          previous_tier: "free" | "standard" | "premium" | null
          provider_event_id: string
          subscription_status: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          new_tier?: "free" | "standard" | "premium" | null
          occurred_at: string
          previous_tier?: "free" | "standard" | "premium" | null
          provider_event_id: string
          subscription_status?: string | null
          user_id?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["subscription_audit_events"]["Insert"]>
        Relationships: []
      }
      subscription_dog_views: {
        Row: {
          dog_id: string
          id: string
          user_id: string
          viewed_at: string
        }
        Insert: {
          dog_id: string
          id?: string
          user_id: string
          viewed_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["subscription_dog_views"]["Insert"]>
        Relationships: []
      }
      subscription_launch_grants: {
        Row: {
          campaign: "founding_200"
          grant_number: number
          granted_at: string
          tier: "premium"
          user_id: string
        }
        Insert: {
          campaign?: "founding_200"
          grant_number: number
          granted_at?: string
          tier?: "premium"
          user_id: string
        }
        Update: Partial<Database["public"]["Tables"]["subscription_launch_grants"]["Insert"]>
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: Partial<Database["public"]["Tables"]["site_settings"]["Insert"]>
        Relationships: []
      }
      profiles: {
        Row: {
          cover_photo_url: string | null
          created_at: string
          full_name: string | null
          id: string
          phone_number: string | null
          profile_picture_url: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          cover_photo_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone_number?: string | null
          profile_picture_url?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>
        Relationships: []
      }
      rate_limit_buckets: {
        Row: {
          action: string
          bucket_key: string
          count: number
          identifier_hash: string
          reset_at: string
          updated_at: string
        }
        Insert: {
          action: string
          bucket_key: string
          count?: number
          identifier_hash: string
          reset_at: string
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["rate_limit_buckets"]["Insert"]>
        Relationships: []
      }
      return_inquiries: {
        Row: {
          adopter_id: string
          appointment_id: string
          created_at: string
          dog_id: string | null
          id: string
          shelter_id: string
        }
        Insert: {
          adopter_id: string
          appointment_id: string
          created_at?: string
          dog_id?: string | null
          id?: string
          shelter_id: string
        }
        Update: Partial<Database["public"]["Tables"]["return_inquiries"]["Insert"]>
        Relationships: []
      }
      shelters: {
        Row: {
          address_line: string | null
          bank_account_name: string | null
          bank_account_number: string | null
          bank_name: string | null
          country: string | null
          created_at: string
          description: string | null
          district: string | null
          email: string | null
          facebook_url: string | null
          google_maps_url: string | null
          hygiene_rating: number | null
          id: string
          instagram_url: string | null
          logo_url: string | null
          meeting_instructions: string | null
          name: string
          phone_number: string | null
          postal_code: string | null
          professionalism_rating: number | null
          promptpay_id: string | null
          province: string | null
          shelter_size: number | null
          shelter_type: string | null
          subdistrict: string | null
          updated_at: string
          website_url: string | null
        }
        Insert: {
          address_line?: string | null
          bank_account_name?: string | null
          bank_account_number?: string | null
          bank_name?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          district?: string | null
          email?: string | null
          facebook_url?: string | null
          google_maps_url?: string | null
          hygiene_rating?: number | null
          id?: string
          instagram_url?: string | null
          logo_url?: string | null
          meeting_instructions?: string | null
          name: string
          phone_number?: string | null
          postal_code?: string | null
          professionalism_rating?: number | null
          promptpay_id?: string | null
          province?: string | null
          shelter_size?: number | null
          shelter_type?: string | null
          subdistrict?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["shelters"]["Insert"]>
        Relationships: []
      }
      shelter_regular_hours: {
        Row: {
          closes_at: string | null
          created_at: string
          day_of_week: number
          id: string
          is_closed: boolean
          opens_at: string | null
          shelter_id: string
          slot_duration_minutes: number
          updated_at: string
        }
        Insert: {
          closes_at?: string | null
          created_at?: string
          day_of_week: number
          id?: string
          is_closed?: boolean
          opens_at?: string | null
          shelter_id: string
          slot_duration_minutes?: number
          updated_at?: string
        }
        Update: Partial<Database["public"]["Tables"]["shelter_regular_hours"]["Insert"]>
        Relationships: []
      }
      shelter_users: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          role: Database["public"]["Enums"]["shelter_membership_role"]
          shelter_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          role?: Database["public"]["Enums"]["shelter_membership_role"]
          shelter_id: string
        }
        Update: Partial<Database["public"]["Tables"]["shelter_users"]["Insert"]>
        Relationships: []
      }
      wishlists: {
        Row: {
          adopter_id: string
          created_at: string
          dog_id: string
        }
        Insert: {
          adopter_id: string
          created_at?: string
          dog_id: string
        }
        Update: Partial<Database["public"]["Tables"]["wishlists"]["Insert"]>
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: {
      save_dog_media_order: {
        Args: { p_dog_id: string; p_items: Json; p_traits: Json; p_expected_manifest: string | null }
        Returns: undefined
      }
      replace_dog_matching_tags: {
        Args: { p_dog_id: string; p_shelter_id: string; p_actor_id: string; p_actor_role: "admin" | "shelter_admin"; p_traits: Json }
        Returns: undefined
      }
      ensure_launch_premium_grant_for_user: {
        Args: { p_user_id: string }
        Returns: {
          grant_number: number | null
          granted: boolean
        }[]
      }
      record_subscription_dog_view_for_user: {
        Args: { p_dog_id: string; p_tier: string; p_user_id: string }
        Returns: {
          allowed: boolean
          next_reset_at: string | null
          unique_views: number
          view_limit: number | null
          was_new: boolean
        }[]
      }
      toggle_subscription_wishlist_for_user: {
        Args: { p_adopter_id: string; p_dog_id: string; p_tier: string; p_user_id: string }
        Returns: {
          limit_reached: boolean
          saved: boolean
          wishlist_count: number
          wishlist_limit: number | null
        }[]
      }
    }
    Enums: {
      app_role: "adopter" | "shelter_admin" | "admin"
      adopter_document_type: "id_copy" | "house_image" | "income_statement" | "other"
      adopter_verification_status: "not_started" | "submitted" | "approved" | "needs_updates"
      dog_adoption_status: "draft" | "available" | "reserved" | "adopted" | "unavailable"
      dog_care_document_type: "adoption_document" | "vaccination_proof" | "medical_record" | "other"
      dog_care_document_visibility: "adopter_visible" | "shelter_only"
      dog_care_event_type: "medical" | "behavior" | "diet" | "follow_up" | "general" | "adoption"
      dog_energy_level: "low" | "medium" | "high"
      dog_gender: "male" | "female" | "unknown"
      dog_size: "small" | "medium" | "large" | "extra_large"
      dog_vaccination_status: "unknown" | "not_started" | "partial" | "up_to_date" | "overdue"
      dog_vaccination_verification_status: "verified" | "pending" | "unknown"
      shelter_membership_role: "owner" | "staff" | "viewer"
      application_status: "draft" | "submitted" | "under_review" | "approved" | "rejected" | "withdrawn"
      appointment_status: "requested" | "confirmed" | "completed" | "cancelled" | "no_show"
      availability_type: "available" | "unavailable"
      application_document_type: "house_image" | "income_statement" | "id_copy" | "other"
      question_type: "short_text" | "long_text" | "single_choice" | "multiple_choice" | "boolean" | "number" | "date"
    }
    CompositeTypes: Record<never, never>
  }
}

export type Dog = Database["public"]["Tables"]["dogs"]["Row"]
export type DogCareRecord = Database["public"]["Tables"]["dog_care_records"]["Row"]
export type DogCareDocument = Database["public"]["Tables"]["dog_care_documents"]["Row"]
export type DogCareTimelineEvent = Database["public"]["Tables"]["dog_care_timeline_events"]["Row"]
export type DogPhoto = Database["public"]["Tables"]["dog_photos"]["Row"]
export type DogTrait = Database["public"]["Tables"]["dog_traits"]["Row"]
export type DogVaccinationRecord = Database["public"]["Tables"]["dog_vaccination_records"]["Row"]
export type AdminAuditEvent = Database["public"]["Tables"]["admin_audit_events"]["Row"]
export type ProductAnalyticsEvent = Database["public"]["Tables"]["product_analytics_events"]["Row"]
export type PawjaiProfile = Database["public"]["Tables"]["pawjai_profile"]["Row"]
export type Shelter = Database["public"]["Tables"]["shelters"]["Row"]
export type ShelterUser = Database["public"]["Tables"]["shelter_users"]["Row"]
export type Profile = Database["public"]["Tables"]["profiles"]["Row"]
export type RateLimitBucket = Database["public"]["Tables"]["rate_limit_buckets"]["Row"]
export type Adopter = Database["public"]["Tables"]["adopters"]["Row"]
export type AdopterDocument = Database["public"]["Tables"]["adopter_documents"]["Row"]
export type AdopterPreference = Database["public"]["Tables"]["adopter_preferences"]["Row"]
export type AdopterProfile = Database["public"]["Tables"]["adopter_profiles"]["Row"]
export type Appointment = Database["public"]["Tables"]["appointments"]["Row"]
export type Wishlist = Database["public"]["Tables"]["wishlists"]["Row"]

export type DogWithCover = Dog & { cover_photo: string | null }

export type DogFilter = {
  gender?: Database["public"]["Enums"]["dog_gender"]
  size?: Database["public"]["Enums"]["dog_size"]
  energy_level?: Database["public"]["Enums"]["dog_energy_level"]
  sterilized?: boolean
  good_with_kids?: boolean
  good_with_dogs?: boolean
  good_with_cats?: boolean
}
