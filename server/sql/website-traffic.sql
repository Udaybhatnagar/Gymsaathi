-- Public website traffic, grouped by day, browser, visit and page category.
CREATE TABLE IF NOT EXISTS website_traffic (
  view_date  DATE NOT NULL,
  visitor_id UUID NOT NULL,
  visit_id   UUID NOT NULL,
  page       TEXT NOT NULL CHECK (page IN ('home', 'login', 'demo', 'checkin', 'payment')),
  page_views BIGINT NOT NULL DEFAULT 1 CHECK (page_views > 0),
  PRIMARY KEY (view_date, visitor_id, visit_id, page)
);
