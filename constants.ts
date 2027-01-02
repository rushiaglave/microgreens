
import { Benefit, Review } from './types';

export const BUSINESS_NAME = 'Prakriti Greens';
export const WHATSAPP_NUMBER = '919518554338';
export const DISPLAY_PHONE = '+91 9518554338';
// FSSAI basic registration (numbers starting with 2 are registrations, 1 are licences).
// Shown in the site footer; shop bills use Settings > Shop details (supabase/06_fssai.sql).
export const FSSAI_NUMBER = '21526084013509';

// Delivery charge. Keep in step with place_order() in supabase/schema.sql,
// which calculates the real total.
export const FREE_DELIVERY_THRESHOLD = 499;
export const DELIVERY_FEE = 50;

export const BENEFITS: Benefit[] = [
  {
    title: '40× Scientific Potency',
    description: 'Our living microgreens are laboratory tested to contain up to 40× the nutrient and antioxidant density of mature plants. Maximum vitality in every crunch.',
    icon: 'fa-solid fa-microscope',
  },
  {
    title: 'Airtight Sealed Containers',
    description: 'Fresh cut vegetables and ready-to-cook kits are triple-washed, ozone sanitized, and sealed in airtight food-grade tubs to lock in peak moisture & nutrients for 5+ days.',
    icon: 'fa-solid fa-box-archive',
  },
  {
    title: 'Living Trays in Your Kitchen',
    description: 'Living Trays arrive actively growing with roots intact. Harvest seconds before consumption for zero enzyme decay and ultimate farm freshness.',
    icon: 'fa-solid fa-seedling',
  },
  {
    title: 'Zero Prep, 10-Min Cooking',
    description: 'No peeling, no chopping, zero food waste. Open the sealed container, toss straight into the pan or pot, and enjoy gourmet farm meals in minutes.',
    icon: 'fa-solid fa-clock',
  },
];

export const INSTAGRAM_REVIEWS: Review[] = [
  {
    name: 'Dr. Ananya Joshi',
    handle: '@ananya_lifestyle',
    text: 'The ready-to-cook paneer & veggie kit in the sealed container is a game changer for busy clinic days! Zero chopping, fresh microgreens on top, done in 8 minutes. 🍱',
    rating: 5,
  },
  {
    name: 'Priya Sharma',
    handle: '@priya_wellness',
    text: 'These microgreens changed my morning routine. The Royal Sango radish variety is peppery, fresh, and stays alive on my kitchen counter! 🌱',
    rating: 5,
  },
  {
    name: 'Chef Kabir Deshmukh',
    handle: '@kabir_cooks',
    text: 'The gourmet stir-fry cut vegetable container arrived crisp, dry, and sealed airtight. The cut precision is chef-grade. Perfect crunch every time.',
    rating: 5,
  },
  {
    name: 'Sneha Patel',
    handle: '@snehaeats',
    text: 'The Alphonso mangoes and seasonal fruits are unreal! Impossibly sweet, juicy, and zero fibre. Prakriti Greens delivers farm purity every single time 🥭',
    rating: 5,
  },
  {
    name: 'Rohan Kulkarni',
    handle: '@rohanfit',
    text: 'Broccoli sprouts and sunflower greens in the deli pack are insanely fresh. My salads and protein bowls have never tasted this vibrant.',
    rating: 5,
  },
  {
    name: 'Arjun Mehta',
    handle: '@arjun_health',
    text: 'The traditional stew & curry pre-cut container saved me 30 minutes of prep today. Sambar was ready in a flash with zero vegetable waste. So practical!',
    rating: 5,
  },
];

