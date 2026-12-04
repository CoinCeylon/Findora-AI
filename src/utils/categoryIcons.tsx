import React from 'react';
import { 
  Apple, 
  Shirt, 
  Laptop, 
  Wrench, 
  Armchair, 
  CookingPot, 
  Truck, 
  Compass, 
  HeartHandshake, 
  Pill, 
  Utensils, 
  Hammer, 
  DraftingCompass, 
  HardHat, 
  Users, 
  Sparkles, 
  Scissors, 
  GraduationCap, 
  BookOpen, 
  Building2, 
  Briefcase, 
  UserCheck, 
  Store, 
  ShoppingBag, 
  CreditCard, 
  Smartphone, 
  Coins, 
  FileText, 
  CheckCircle2, 
  Package, 
  Check, 
  Bike, 
  Train, 
  Car, 
  TreePine, 
  Landmark, 
  Waves,
  LucideIcon
} from 'lucide-react';

/**
 * Returns the distinctive LucideIcon component for any retail category
 */
export function getRetailCategoryIconComponent(categoryId?: string): LucideIcon {
  const norm = (categoryId || '').toLowerCase().trim();
  switch (norm) {
    case 'groceries':
    case 'grocery':
    case 'pantry':
      return Apple;
    case 'clothing':
    case 'apparel':
    case 'fashion':
      return Shirt;
    case 'electronics':
    case 'gadgets':
    case 'computing':
      return Laptop;
    case 'hardware_tools':
    case 'hardware':
    case 'tools':
      return Wrench;
    case 'furniture':
    case 'decor':
      return Armchair;
    case 'home_kitchen':
    case 'kitchen':
    case 'cookware':
      return CookingPot;
    default:
      return ShoppingBag;
  }
}

/**
 * Returns the distinctive LucideIcon component for any service or trade
 */
export function getServiceCategoryIconComponent(serviceType?: string): LucideIcon {
  const norm = (serviceType || '').toLowerCase().trim();
  switch (norm) {
    case 'delivery':
    case 'courier':
    case 'logistics':
      return Truck;
    case 'mechanic':
    case 'vehicle_repair':
    case 'auto':
      return Wrench;
    case 'guide':
    case 'tour_guide':
    case 'tourism':
    case 'travel':
      return Compass;
    case 'ayurvedic':
    case 'ayurveda':
    case 'wellness':
    case 'traditional_medicine':
      return HeartHandshake;
    case 'pharmacy':
    case 'medicine':
    case 'chemist':
      return Pill;
    case 'hospitality':
    case 'dining':
    case 'restaurant':
    case 'hotel':
      return Utensils;
    case 'carpenter':
    case 'woodwork':
      return Hammer;
    case 'architect':
    case 'architecture':
    case 'interior_design':
      return DraftingCompass;
    case 'engineer':
    case 'engineering':
    case 'civil_engineer':
      return HardHat;
    case 'labour':
    case 'general_labour':
    case 'workforce':
      return Users;
    case 'beauty_parlour':
    case 'beauty':
    case 'bridal':
      return Sparkles;
    case 'salon':
    case 'barber':
    case 'hair_styling':
      return Scissors;
    case 'tutor':
    case 'tutor_maths':
    case 'tutor_science':
    case 'tutor_languages':
    case 'teacher':
    case 'education':
      return GraduationCap;
    case 'institute':
    case 'tuition_academy':
    case 'academy':
      return BookOpen;
    case 'employer':
    case 'hiring':
      return Building2;
    case 'job_seeker':
      return UserCheck;
    case 'tech_coding':
    case 'software':
      return Laptop;
    default:
      return Briefcase;
  }
}

/**
 * Universal category icon resolver across retail, service, education and jobs
 */
export function getUnifiedCategoryIconComponent(idOrSlug?: string): LucideIcon {
  const norm = (idOrSlug || '').toLowerCase().trim();

  // Retail checks
  if (['groceries', 'grocery', 'clothing', 'electronics', 'hardware_tools', 'furniture', 'home_kitchen'].includes(norm)) {
    return getRetailCategoryIconComponent(norm);
  }

  // Service checks
  return getServiceCategoryIconComponent(norm);
}

/**
 * Returns icon for fulfilment method (Local delivery vs In-store collection)
 */
export function getFulfilmentIconComponent(type: 'delivery' | 'pickup' | string): LucideIcon {
  if (type === 'delivery') return Truck;
  return Store;
}

/**
 * Returns icon for payment methods
 */
export function getPaymentMethodIconComponent(methodId: string): LucideIcon {
  switch (methodId) {
    case 'card':
      return CreditCard;
    case 'apple_pay':
      return Smartphone;
    case 'cash_on_delivery':
      return Coins;
    case 'bank_transfer':
      return Building2;
    default:
      return CreditCard;
  }
}

/**
 * Returns icon for order status lifecycle steps
 */
export function getOrderStatusIconComponent(status: string): LucideIcon {
  switch (status) {
    case 'placed':
      return FileText;
    case 'confirmed':
      return CheckCircle2;
    case 'preparing':
      return Package;
    case 'dispatched':
      return Truck;
    case 'ready_for_pickup':
      return Store;
    case 'completed':
      return Check;
    default:
      return Package;
  }
}

/**
 * Returns icon for travel transport modes
 */
export function getTransportIconComponent(modeId: string): LucideIcon {
  switch (modeId) {
    case 'scenic_train':
    case 'train':
      return Train;
    case 'scooter':
    case 'bike':
      return Bike;
    case 'tuk_tuk':
      return Truck;
    case 'car_driver':
    case 'car':
    default:
      return Car;
  }
}

/**
 * Returns icon for travel interest / activity tags
 */
export function getInterestIconComponent(interestId: string): LucideIcon {
  switch (interestId) {
    case 'cultural_heritage':
      return Landmark;
    case 'nature_wellness':
      return TreePine;
    case 'ayurveda':
      return HeartHandshake;
    case 'local_food':
      return Utensils;
    case 'artisan_crafts':
      return Hammer;
    case 'beaches':
      return Waves;
    case 'adventure':
    default:
      return Compass;
  }
}
