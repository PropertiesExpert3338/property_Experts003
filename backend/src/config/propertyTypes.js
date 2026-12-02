/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
const PROPERTY_TYPES = {
  'Properties': [
    'Apartment', 'Studio Apartment', 'Penthouse', 'Duplex', 'Triplex', 'Bungalow',
    'Independent House', 'Luxury Villa', 'Farmhouse', 'Row House', 'Townhouse',
    'Builder Floor', 'Garden Apartment', 'Serviced Apartment', 'Loft Apartment',
    'Residential Flat', 'Vacation Home', 'Holiday Home', 'Cottage', 'Mansion',
    'Residential Villa', 'Gated Community Villa', 'Retirement Home',
    'Shared Accommodation', 'Residential Complex', 'Office Space', 'Retail Shop',
    'Showroom', 'Shopping Mall', 'Commercial Complex', 'Business Centre',
    'Co-working Space', 'IT Park', 'Corporate Office', 'Restaurant Space',
    'Hotel', 'Banquet Hall', 'Clinic Space', 'Warehouse', 'Industrial Shed',
    'Factory', 'Manufacturing Unit', 'Commercial Building',
  ],
  'Plots / Lands': [
    'Residential Plot', 'Commercial Plot', 'Industrial Plot', 'Agricultural Land',
    'Farm Land', 'NA Plot (Non-Agricultural)', 'Plantation Land', 'Corner Plot',
    'Gated Community Plot', 'Development Land', 'Institutional Land', 'Mixed-use Plot',
  ],
  Rentals: [
    'Apartment for Rent', 'Studio Apartment for Rent', 'Penthouse for Rent',
    'Duplex for Rent', 'Bungalow for Rent', 'Independent House for Rent',
    'Villa for Rent', 'Farmhouse for Rent', 'PG Accommodation', 'Shared Room',
    'Row House for Rent', 'Serviced Apartment for Rent', 'Office Space for Rent',
    'Retail Shop for Rent', 'Showroom for Rent', 'Warehouse for Rent',
    'Godown for Rent', 'Industrial Shed for Rent', 'Factory for Rent',
    'Restaurant Space for Rent', 'Co-working Space for Rent', 'Commercial Building for Rent',
  ],
};

const MAIN_TYPES = Object.keys(PROPERTY_TYPES);
const subtypesFor = (mainType) => PROPERTY_TYPES[mainType] || [];
const isValidPropertyTypePair = (mainType, subtype) =>
  subtypesFor(mainType).includes(subtype);

module.exports = { PROPERTY_TYPES, MAIN_TYPES, subtypesFor, isValidPropertyTypePair };
