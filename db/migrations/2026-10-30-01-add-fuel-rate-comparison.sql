-- Migration: Add Fuel Rate Comparison tables and seed Ontario Esso Cardlock stations

CREATE TABLE IF NOT EXISTS fuel_station_mappings (
    id SERIAL PRIMARY KEY,
    canonical_name VARCHAR(150) NOT NULL,
    city VARCHAR(100) NOT NULL,
    province VARCHAR(10) NOT NULL DEFAULT 'ON',
    avaal_site_id VARCHAR(50),
    harnois_site_code VARCHAR(50),
    address VARCHAR(255),
    postal_code VARCHAR(20),
    is_fleet_hub BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fuel_station_mappings_avaal ON fuel_station_mappings(avaal_site_id) WHERE avaal_site_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_fuel_station_mappings_harnois ON fuel_station_mappings(harnois_site_code) WHERE harnois_site_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS fuel_daily_rates (
    id SERIAL PRIMARY KEY,
    rate_date DATE NOT NULL,
    provider VARCHAR(20) NOT NULL, -- 'AVAAL' or 'HARNOIS'
    station_mapping_id INTEGER REFERENCES fuel_station_mappings(id) ON DELETE SET NULL,
    site_id VARCHAR(50) NOT NULL, -- avaal_site_id or harnois_site_code
    site_name VARCHAR(150) NOT NULL,
    province VARCHAR(10) NOT NULL DEFAULT 'ON',
    product VARCHAR(50) NOT NULL DEFAULT 'DSL EFF LS',
    base_price NUMERIC(10, 4) NOT NULL, -- $/L before provincial tax or as quoted
    prov_tax NUMERIC(10, 4) NOT NULL DEFAULT 0.0900, -- $/L
    gst_hst NUMERIC(10, 4) NOT NULL DEFAULT 0, -- $/L
    gross_price_per_litre NUMERIC(10, 4) NOT NULL, -- Final $/L after all taxes
    source_filename VARCHAR(255),
    organization_id UUID DEFAULT 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fuel_daily_rates_unique 
ON fuel_daily_rates(rate_date, provider, site_id, product);

CREATE INDEX IF NOT EXISTS idx_fuel_daily_rates_lookup 
ON fuel_daily_rates(rate_date, province);

-- Seed Canonical Ontario Esso Cardlock Stations
INSERT INTO fuel_station_mappings (canonical_name, city, province, avaal_site_id, harnois_site_code, address, is_fleet_hub) VALUES
('Esso Hamilton', 'Hamilton', 'ON', '58425', 'HAMILTON02', '1414 Burlington St E, Hamilton, L8H 0B1', true),
('Esso Woodstock Travel Center', 'Woodstock', 'ON', '58608', 'WOODSTOCK01', '714983 Oxford Road 4, Woodstock, N4S 7V9', true),
('Esso Woodstock (Mill St)', 'Woodstock', 'ON', '58516', 'WOODSTOCK02', '535 Mill Street, Woodstock, N4S 7V6', true),
('Esso Mississauga (Dixie / Vanguard)', 'Mississauga', 'ON', '58421', 'MISSISSAUG06', '6965 Vanguard Drive, Mississauga, L5S 1B2', true),
('Esso Mississauga (Goreway)', 'Mississauga', 'ON', '58528', 'MISSISSAUG07', '6501 Goreway Dr., Mississauga, L4V 1V6', true),
('Esso Mississauga (Pearson)', 'Mississauga', 'ON', '58496', NULL, 'Pearson Airport Area, Mississauga', true),
('Esso London Fuel CTR', 'London', 'ON', '58159', 'LONDON01', '7340 Colonel Talbot Road, London, N6L 1H8', true),
('Esso Chatham Bloomfield', 'Chatham', 'ON', '58847', 'CHATHAM01', '22216 Bloomfield Rd Bet, Chatham, N7M 5J6', true),
('Esso Belleville K2', 'Belleville', 'ON', '58831', 'BELLEVILLE01', '902/902B Wallbridge-Loyalist Rd, Belleville, K8N 4Z5', true),
('Esso Tilbury K2', 'Tilbury', 'ON', '58849', 'TILBURY01', '3613 Queens Line, Tilbury, N0P 2L0', true),
('Esso Sarnia K2', 'Sarnia', 'ON', '58848', 'SARNIA01', '1670 London Line, Sarnia, N7W 1B2', true),
('Esso Bowmanville', 'Bowmanville', 'ON', '58332', 'BOWMANVILL01', '87 Mearns Court, Bowmanville, L1C 4N4', false),
('Esso Bainsville', 'Bainsville', 'ON', '58983', 'BAINSVILLE01', 'Hwy 401 Eastbound, Bainsville, K0C 1E0', false),
('Esso Cornwall', 'Cornwall', 'ON', '58374', 'CORNWALL02', '1400 Boundary Rd, Cornwall, K6H 7V5', false),
('Esso Dunvegan', 'Dunvegan', 'ON', '58394', 'DUNVEGAN01', '1515 County Road, Dunvegan, K0C 1J0', false),
('Esso Hawkesbury', 'Hawkesbury', 'ON', '58980', 'HAWKESBURY01', '345 County Road 17, Hawkesbury, K6A 2Y2', false),
('Esso Spencerville', 'Spencerville', 'ON', '58203', 'SPENCERVIL01', '2025 County Road 44, Spencerville, K0E 1X0', false),
('Esso Toronto (Finch)', 'Toronto', 'ON', '58050', 'TORONTO01', '1140 Finch Ave. W, Toronto, M3J 2E2', true),
('Esso Vaughan', 'Vaughan', 'ON', '58922', 'VAUGHN01', '6535 Langstaff Road, Vaughan, L4H 4J2', true),
('Esso Stouffville Bloomington', 'Whitchurch-Stouffville', 'ON', '58634', 'WHITECHURC01', '5241 Bloomington Rd, Whitchurch-Stouffville, L4A 7X3', false),
('Esso Wingham', 'Wingham', 'ON', '58513', 'WINGHAM01', '40 Kerr Drive, Wingham, N0G 2W0', false),
('Esso Waubaushene', 'Waubaushene', 'ON', '58336', 'WAUBAUSHEN01', '21 Quarry Road, Waubaushene, L0K 2C0', false),
('Esso Nairn Center', 'Nairn Centre', 'ON', '58534', 'NAIRNCENTR01', 'Hwy 17, Nairn Centre, P0M 2L0', false),
('Esso Thessalon', 'Thessalon', 'ON', '58079', 'THESSALON01', '10 Lakeside Drive, Thessalon, P0R 1L0', false),
('Esso Cochrane', 'Cochrane', 'ON', '58683', 'COCHRANE01', '99 Hwy 11 S, Cochrane, P0L 1C0', false),
('Esso Hearst', 'Hearst', 'ON', '58469', 'HEARST01', '1112 Front St Hwy 11 N, Hearst, P0L 1N0', false),
('Esso Clearwater', 'Clearwater', 'ON', NULL, 'CLEARWATER01', 'Clearwater Cardlock, ON', false),
('Esso Ingersoll', 'Ingersoll', 'ON', NULL, 'INGERSOLL01', 'Ingersoll Cardlock, ON', false)
ON CONFLICT DO NOTHING;
