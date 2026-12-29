import { SignDefinition } from '../types';

/**
 * Shared feature specification.
 * MUST stay identical to ml/signs_config.json for cross-compatibility
 * between browser TF.js training and Python TensorFlow/Keras training.
 */
export const SEQUENCE_LENGTH = 30;
export const LANDMARKS_PER_HAND = 21;
export const COORDS_PER_LANDMARK = 3;
export const SHAPE_FEATURES_PER_HAND = LANDMARKS_PER_HAND * COORDS_PER_LANDMARK; // 63
export const GLOBAL_FEATURES_PER_HAND = 4; // [wristX - 0.5, wristY - 0.5, wristZ, present]
export const FEATURES_PER_HAND = SHAPE_FEATURES_PER_HAND + GLOBAL_FEATURES_PER_HAND; // 67
export const NUM_HAND_SLOTS = 2; // Slot 0 = Left hand, Slot 1 = Right hand
export const FEATURE_DIM = NUM_HAND_SLOTS * FEATURES_PER_HAND; // 134

export const FEATURE_SPEC =
  'v1:2hands_x_(21x3_wrist_norm_scale_norm + wrist_xyz_centered + present)_134dim';

export const SIGN_VOCABULARY: SignDefinition[] = [
  {
    id: 'hello',
    label: 'Hello',
    spokenText: 'Hello',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Greeting',
    shortCue: 'Open hand raised near temple, sweeping outward in a crisp salute-wave.',
    steps: [
      'Hold your dominant hand flat with fingers together and palm facing slightly outward.',
      'Place the side of your index finger near your forehead/temple like a gentle salute.',
      'Sweep your hand smoothly outward and forward away from your forehead.',
    ],
    tip: 'Keep the wrist motion smooth and consistent across the 1-second capture window.',
    accentColor: '#10b981',
    recommendedSamples: 15,
  },
  {
    id: 'thank_you',
    label: 'Thank You',
    spokenText: 'Thank you',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Greeting',
    shortCue: 'Fingertips touch chin and move smoothly forward and slightly down.',
    steps: [
      'Keep your dominant hand flat with fingers together, palm facing toward you.',
      'Touch your fingertips gently to your chin (just below your lower lip).',
      'Move your hand forward and slightly downward toward the person you are addressing.',
    ],
    tip: 'Unlike "Good", your hand only touches your chin and extends straight forward.',
    accentColor: '#06b6d4',
    recommendedSamples: 15,
  },
  {
    id: 'yes',
    label: 'Yes',
    spokenText: 'Yes',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Response',
    shortCue: 'Closed "S" fist nods forward and back at the wrist, like a head nod.',
    steps: [
      'Make a relaxed fist ("S" handshape) with your thumb wrapped across the front of your fingers.',
      'Hold your fist upright near shoulder height with knuckles facing forward.',
      'Bend your wrist forward and back 2–3 times like a nodding head.',
    ],
    tip: 'Focus on pivoting from the wrist rather than moving your entire forearm.',
    accentColor: '#22c55e',
    recommendedSamples: 15,
  },
  {
    id: 'no',
    label: 'No',
    spokenText: 'No',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Response',
    shortCue: 'Index and middle fingers tap briskly against the thumb, like a closing beak.',
    steps: [
      'Extend your index finger, middle finger, and thumb while curling your ring and pinky fingers in.',
      'Hold your hand upright near shoulder height facing forward.',
      'Snap your index and middle fingertips together against the thumb tip twice.',
    ],
    tip: 'Angle your hand slightly sideways so the webcam clearly sees the tapping gap.',
    accentColor: '#ef4444',
    recommendedSamples: 15,
  },
  {
    id: 'i_love_you',
    label: 'I Love You',
    spokenText: 'I love you',
    type: 'static',
    hands: '1 Hand',
    category: 'Expression',
    shortCue: 'Classic ILY handshape: thumb, index, and pinky extended; middle and ring folded.',
    steps: [
      'Face your palm forward toward the webcam at chest or shoulder height.',
      'Extend your thumb, index finger, and pinky finger straight out.',
      'Curl your middle and ring fingers down against your palm and hold steady.',
    ],
    tip: 'This combines ASL letters I, L, and Y—hold your palm clearly facing the camera.',
    accentColor: '#ec4899',
    recommendedSamples: 15,
  },
  {
    id: 'how_are_you',
    label: 'How Are You',
    spokenText: 'How are you?',
    type: 'dynamic',
    hands: '2 Hands',
    category: 'Conversation',
    shortCue: 'Curved palms roll outward together ("How"), then index finger points forward ("You").',
    steps: [
      'Curve both hands slightly with knuckles touching near your chest, palms facing down.',
      'Roll both hands forward and outward until palms face upward.',
      'Immediately extend your dominant index finger and point forward toward the listener.',
    ],
    tip: 'Keep both hands centered inside the webcam frame so the roll transition is captured.',
    accentColor: '#8b5cf6',
    recommendedSamples: 18,
  },
  {
    id: 'i_am_fine',
    label: 'I Am Fine',
    spokenText: 'I am fine',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Response',
    shortCue: 'Open "5" hand thumb taps or rests crisply on the center of your chest.',
    steps: [
      'Spread all five fingers open in a relaxed "5" handshape.',
      'Turn your hand sideways so the tip of your thumb points toward your chest.',
      'Tap your thumb lightly once or twice against the center of your chest.',
    ],
    tip: 'Keep the other four fingers spread and visible above the thumb for strong separation.',
    accentColor: '#14b8a6',
    recommendedSamples: 15,
  },
  {
    id: 'i_am_hungry',
    label: 'I Am Hungry',
    spokenText: 'I am hungry',
    type: 'dynamic',
    hands: '1 Hand',
    category: 'Expression',
    shortCue: 'Curved "C" hand moves downward along the center of your chest toward your stomach.',
    steps: [
      'Form a wide "C" handshape with your palm facing your body.',
      'Start just beneath your chin/throat area.',
      'Slide the "C" hand straight down the center of your chest toward your stomach.',
    ],
    tip: 'Ensure the camera frames from your head down to your lower chest.',
    accentColor: '#f59e0b',
    recommendedSamples: 15,
  },
  {
    id: 'what_are_you_doing',
    label: 'What Are You Doing',
    spokenText: 'What are you doing?',
    type: 'dynamic',
    hands: '2 Hands',
    category: 'Conversation',
    shortCue: 'Both "D/L" or bent index hands move side-to-side gently in front of your chest.',
    steps: [
      'Form relaxed curved/pinched hands with palms facing downward at chest height.',
      'Move both hands slightly side-to-side in a gentle alternating bounce (ASL "DO-DO").',
      'Optionally add a slight raised-brow/inquisitive pause at the end of the motion.',
    ],
    tip: 'Keep both wrists visible inside the frame so the 2-hand symmetry is clearly tracked.',
    accentColor: '#6366f1',
    recommendedSamples: 18,
  },
  {
    id: 'i_am_studying',
    label: 'I Am Studying',
    spokenText: 'I am studying',
    type: 'dynamic',
    hands: '2 Hands',
    category: 'Conversation',
    shortCue: 'Non-dominant flat palm faces up ("book"); dominant fingers wiggle over it ("reading").',
    steps: [
      'Hold your non-dominant hand flat in front of you, palm facing upward like an open book.',
      'Point your dominant hand’s spread fingers downward toward the open palm.',
      'Wiggle your dominant fingers subtly back and forth as if absorbing words from the page.',
    ],
    tip: 'Angle the flat "book" hand slightly so both hands remain distinct to the tracker.',
    accentColor: '#0ea5e9',
    recommendedSamples: 18,
  },
];

export const NEUTRAL_SIGN: SignDefinition = {
  id: 'neutral',
  label: 'Neutral',
  spokenText: '',
  type: 'neutral',
  hands: 'Any',
  category: 'System',
  shortCue: 'Resting pose, hands lowered, or transitional movement between signs.',
  steps: [
    'Keep hands relaxed, open, or slowly moving without performing a target ASL sign.',
    'Record a variety of resting poses and transitions so the model rejects non-signs cleanly.',
  ],
  tip: 'Adding 10–15 Neutral samples dramatically reduces false positives between real signs.',
  accentColor: '#64748b',
  recommendedSamples: 12,
};

export const ALL_TRAINING_CLASSES: SignDefinition[] = [...SIGN_VOCABULARY, NEUTRAL_SIGN];

export function getSignById(id: string): SignDefinition | undefined {
  return ALL_TRAINING_CLASSES.find((s) => s.id === id);
}

export function getSignByLabel(label: string): SignDefinition | undefined {
  return ALL_TRAINING_CLASSES.find((s) => s.label.toLowerCase() === label.toLowerCase());
}

export function isNeutralLabel(label: string): boolean {
  return label.trim().toLowerCase() === 'neutral';
}
