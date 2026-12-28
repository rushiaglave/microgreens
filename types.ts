
export type Category = 'vegetables' | 'fruits' | 'dryfruits' | 'microgreens';

// One pack size of a product, with its own price.
export interface ProductVariant {
  id: string;
  label: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  image: string;
  category: Category;
  badge?: string;
  benefits: string[];
  inStock: boolean;
  variants: ProductVariant[]; // only sizes that are on sale
}

export interface CartItem {
  product: Product;
  variant: ProductVariant;
  quantity: number;
}

export interface Benefit {
  title: string;
  description: string;
  icon: string;
}

export interface RecommendationRequest {
  goal: string;
  preferences: string;
}

export interface RecommendationResponse {
  suggestedGreens: string[];
  reasoning: string;
  usageTips: string;
}

export interface Review {
  name: string;
  text: string;
  rating: number;
  handle: string;
}
