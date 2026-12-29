export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  frontpage: {
    Tables: {
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          position?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      feeds: {
        Row: {
          id: string;
          user_id: string;
          category: string | null;
          url: string;
          site: string;
          title: string;
          read_until: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          category?: string | null;
          url: string;
          site?: string;
          title: string;
          read_until?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category?: string | null;
          url?: string;
          site?: string;
          title?: string;
          read_until?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'feeds_category_fkey';
            columns: ['category'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      marks: {
        Row: {
          feed: string;
          key: string;
          user_id: string;
          is_read: boolean;
          marked_at: string;
        };
        Insert: {
          feed: string;
          key: string;
          user_id?: string;
          is_read: boolean;
          marked_at?: string;
        };
        Update: {
          feed?: string;
          key?: string;
          user_id?: string;
          is_read?: boolean;
          marked_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'marks_feed_fkey';
            columns: ['feed'];
            isOneToOne: false;
            referencedRelation: 'feeds';
            referencedColumns: ['id'];
          },
        ];
      };
      saved: {
        Row: {
          id: string;
          user_id: string;
          key: string;
          url: string;
          title: string;
          source: string;
          excerpt: string;
          author: string;
          image: string;
          html: string;
          published_at: string | null;
          saved_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          key: string;
          url: string;
          title: string;
          source: string;
          excerpt?: string;
          author?: string;
          image?: string;
          html?: string;
          published_at?: string | null;
          saved_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          key?: string;
          url?: string;
          title?: string;
          source?: string;
          excerpt?: string;
          author?: string;
          image?: string;
          html?: string;
          published_at?: string | null;
          saved_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          user_id: string;
          prefs: Json;
        };
        Insert: {
          user_id?: string;
          prefs?: Json;
        };
        Update: {
          user_id?: string;
          prefs?: Json;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      follow: {
        Args: { p_feeds: Json };
        Returns: number;
      };
      set_read: {
        Args: { p_feeds: Json; p_marks?: Json };
        Returns: undefined;
      };
      start: {
        Args: { p_lang: string };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
