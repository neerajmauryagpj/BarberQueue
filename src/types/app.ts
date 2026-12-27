export type AppMode = 'customer' | 'owner';

export type QueueStatus = 'active' | 'paused' | 'closed';

export type TokenStatus =
  | 'waiting'
  | 'called'
  | 'serving'
  | 'completed'
  | 'skipped'
  | 'cancelled'
  | 'no_show';
