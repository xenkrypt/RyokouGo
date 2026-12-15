-- Saving deletes old plans, which looks them up by age.
CREATE INDEX itineraries_created_at_idx ON itineraries (created_at);
