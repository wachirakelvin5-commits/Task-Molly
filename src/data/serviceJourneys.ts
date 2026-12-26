// "Make it yours": the tailored step in the request journey, per service.
// Each service lists groups of choices; people tap what they want (all optional). The choices are
// saved with the request (preferences) and written into its description so providers see them.
// Services without an entry here skip this step.

export interface ChoiceGroup {
  id: string;
  label: string;
  /** 'one' = pick one; 'many' = pick any. */
  pick: 'one' | 'many';
  options: string[];
}

export interface ServiceJourney {
  title: string;     // headline of the step
  subtitle: string;  // one warm line under it
  groups: ChoiceGroup[];
  notesPrompt?: string; // optional free-text box at the end
}

export const SERVICE_JOURNEYS: Record<string, ServiceJourney> = {
  cook_meal: {
    title: 'Let\u2019s plan your menu',
    subtitle: 'Pick what your household loves. Your cook will plan every meal around it.',
    groups: [
      { id: 'meals', label: 'Meals', pick: 'many', options: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] },
      { id: 'protein', label: 'Protein', pick: 'many', options: ['Chicken', 'Beef', 'Goat', 'Fish', 'Eggs', 'Beans & lentils', 'Plant-based'] },
      { id: 'carbs', label: 'Carbs', pick: 'many', options: ['Ugali', 'Rice', 'Chapati', 'Potatoes', 'Pasta', 'Nduma & sweet potatoes', 'Matoke'] },
      { id: 'veggies', label: 'Veggies', pick: 'many', options: ['Sukuma wiki', 'Spinach', 'Cabbage', 'Managu & terere', 'Fresh salad', 'Steamed vegetables'] },
      { id: 'style', label: 'Cooking style', pick: 'many', options: ['Kenyan home-style', 'Swahili coast', 'Continental', 'Indian', 'Light & healthy'] },
      { id: 'diet', label: 'Dietary needs', pick: 'many', options: ['Halal', 'No pork', 'Vegetarian', 'Low salt', 'Diabetic-friendly', 'Nut allergy'] },
      { id: 'people', label: 'Cooking for', pick: 'one', options: ['1\u20132 people', '3\u20134 people', '5\u20136 people', '7+ people'] },
    ],
    notesPrompt: 'Favourite dishes, foods to avoid, kitchen notes\u2026',
  },
  mama_fua: {
    title: 'How do you like your laundry?',
    subtitle: 'Tell us how you care for your clothes, and it\u2019s done exactly that way.',
    groups: [
      { id: 'load', label: 'Load size', pick: 'one', options: ['Small (up to 15 items)', 'Medium (15\u201330 items)', 'Large (30+ items)'] },
      { id: 'items', label: 'What\u2019s in it', pick: 'many', options: ['Everyday clothes', 'Bedding', 'Towels', 'Curtains', 'Baby clothes', 'School uniforms'] },
      { id: 'wash', label: 'Washing', pick: 'one', options: ['Hand wash', 'Machine wash', 'Either is fine'] },
      { id: 'finish', label: 'Finish', pick: 'one', options: ['Fold only', 'Iron & fold', 'Iron & hang'] },
      { id: 'care', label: 'Special care', pick: 'many', options: ['Separate whites', 'Gentle detergent', 'Unscented (sensitive skin)', 'Dry indoors', 'Use my detergent'] },
    ],
    notesPrompt: 'Delicates, stains to watch for, where to hang\u2026',
  },
  indoor_cleaning: {
    title: 'Your home, your way',
    subtitle: 'Tell us about your space and what matters most to you.',
    groups: [
      { id: 'size', label: 'Home size', pick: 'one', options: ['Studio / bedsitter', '1 bedroom', '2 bedrooms', '3 bedrooms', '4+ bedrooms'] },
      { id: 'type', label: 'Type of clean', pick: 'one', options: ['Standard clean', 'Deep clean', 'Move-in / move-out'] },
      { id: 'focus', label: 'Give extra love to', pick: 'many', options: ['Kitchen', 'Bathrooms', 'Bedrooms', 'Living area', 'Inside windows', 'Fridge & oven', 'Balcony'] },
      { id: 'products', label: 'Cleaning products', pick: 'one', options: ['Use my products', 'Bring eco-friendly products', 'Either is fine'] },
      { id: 'pets', label: 'Pets at home', pick: 'one', options: ['Yes', 'No'] },
    ],
    notesPrompt: 'Rooms to skip, fragile items, how to get in\u2026',
  },
  grocery_shopping: {
    title: 'Shop it like you would',
    subtitle: 'Where you like to buy, and how to handle the little decisions.',
    groups: [
      { id: 'where', label: 'Where to shop', pick: 'many', options: ['Supermarket', 'Open-air market', 'Butchery', 'Wherever is best value'] },
      { id: 'budget', label: 'Budget', pick: 'one', options: ['Under KES 3,000', 'KES 3,000\u20137,000', 'KES 7,000\u201315,000', 'KES 15,000+'] },
      { id: 'out_of_stock', label: 'If something\u2019s out of stock', pick: 'one', options: ['Call me first', 'Choose a similar item', 'Skip it'] },
      { id: 'produce', label: 'Fruit & veg', pick: 'one', options: ['Ripe for today', 'Ripe in a few days', 'A mix'] },
      { id: 'delivery', label: 'On delivery', pick: 'one', options: ['Hand it to me', 'Leave it with the guard', 'Pack it away in my kitchen'] },
    ],
  },
  errand_runner: {
    title: 'What can we take off your plate?',
    subtitle: 'Tell us the kind of errands and how you\u2019d like to be kept in the loop.',
    groups: [
      { id: 'type', label: 'Errands', pick: 'many', options: ['Bill payments', 'Parcel pick-up & drop-off', 'Bank & queues', 'Documents & offices', 'Shopping run', 'Something else'] },
      { id: 'when', label: 'How soon', pick: 'one', options: ['Today', 'Within 2 days', 'This week'] },
      { id: 'updates', label: 'Keep me posted by', pick: 'many', options: ['Photo of receipts', 'A call when done', 'WhatsApp updates'] },
      { id: 'cash', label: 'Paying for things', pick: 'one', options: ['I\u2019ll send cash by M-Pesa first', 'Runner pays, I refund'] },
    ],
  },
};

export function journeyFor(serviceId: string | undefined | null): ServiceJourney | null {
  return (serviceId && SERVICE_JOURNEYS[serviceId]) || null;
}
