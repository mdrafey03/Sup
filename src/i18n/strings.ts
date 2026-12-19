/**
 * Client-app wording in English and Hindi. The coach side stays in English.
 * `hi` must have every key `en` has (TypeScript checks it), so a screen can never
 * show a missing line. {name}-style parts are filled in by `t()`.
 */

export const en = {
  'lang.en': 'English',
  'lang.hi': 'हिंदी',
  'lang.label': 'Language',

  'nav.today': 'Today',
  'nav.plan': 'My plan',
  'nav.log': 'Log',
  'nav.checkin': 'Check-in',
  'nav.me': 'Me',

  'common.with': 'with {coach}',
  'common.soon': 'Coming soon',

  'today.greeting': 'Hi {name}',
  'today.title': 'Today',
  'today.emptyTitle': 'Your day starts here',
  'today.emptyBody': 'Once {coach} shares your plan, today’s targets show here: food, training, water, sleep and steps.',

  'plan.title': 'My plan',
  'plan.emptyTitle': 'Your plan is on its way',
  'plan.emptyBody': 'After your counseling call and fitness test, {coach} builds your training and nutrition plan. It appears here, with notes from your coach.',

  'log.title': 'Log',
  'log.intro': 'A few taps a day keeps your coach in the loop.',
  'log.food': 'Food',
  'log.foodHint': 'Meals and protein',
  'log.training': 'Training',
  'log.trainingHint': 'Session, minutes and how hard',
  'log.water': 'Water',
  'log.waterHint': 'Litres today',
  'log.sleep': 'Sleep',
  'log.sleepHint': 'Hours last night',
  'log.weight': 'Morning weight',
  'log.weightHint': 'Fasted, after the toilet',
  'log.photos': 'Photos',
  'log.photosHint': 'Front, side and back',

  'checkin.title': 'Weekly check-in',
  'checkin.emptyTitle': 'Check in once a week',
  'checkin.emptyBody': 'Your biggest win, what got in the way, your focus for next week, your measurements and photos. {coach} reviews it and replies here.',

  'me.title': 'Me',
  'me.privacyTitle': 'Your privacy',
  'me.privacyBody': 'Only you and {coach} can see your data. Other clients can never see it.',
  'me.dataTitle': 'Your data',
  'me.dataBody': 'Download everything you’ve logged, or ask for it to be deleted.',
  'me.signOut': 'Sign out',
} as const

export type StringKey = keyof typeof en

export const hi: Record<StringKey, string> = {
  'lang.en': 'English',
  'lang.hi': 'हिंदी',
  'lang.label': 'भाषा',

  'nav.today': 'आज',
  'nav.plan': 'मेरा प्लान',
  'nav.log': 'लॉग',
  'nav.checkin': 'चेक-इन',
  'nav.me': 'मैं',

  'common.with': '{coach} के साथ',
  'common.soon': 'जल्द आ रहा है',

  'today.greeting': 'नमस्ते {name}',
  'today.title': 'आज',
  'today.emptyTitle': 'आपका दिन यहाँ से शुरू होता है',
  'today.emptyBody': '{coach} आपका प्लान शेयर करेंगे, तब आज के टारगेट यहाँ दिखेंगे: खाना, ट्रेनिंग, पानी, नींद और कदम।',

  'plan.title': 'मेरा प्लान',
  'plan.emptyTitle': 'आपका प्लान तैयार हो रहा है',
  'plan.emptyBody': 'काउंसलिंग कॉल और फिटनेस टेस्ट के बाद {coach} आपका ट्रेनिंग और न्यूट्रिशन प्लान बनाएंगे। वह यहाँ दिखेगा, कोच के नोट्स के साथ।',

  'log.title': 'लॉग',
  'log.intro': 'रोज़ कुछ टैप, और आपके कोच को सब पता रहता है।',
  'log.food': 'खाना',
  'log.foodHint': 'मील और प्रोटीन',
  'log.training': 'ट्रेनिंग',
  'log.trainingHint': 'सेशन, मिनट और कितनी मेहनत',
  'log.water': 'पानी',
  'log.waterHint': 'आज कितने लीटर',
  'log.sleep': 'नींद',
  'log.sleepHint': 'कल रात कितने घंटे',
  'log.weight': 'सुबह का वज़न',
  'log.weightHint': 'खाली पेट, टॉयलेट के बाद',
  'log.photos': 'फोटो',
  'log.photosHint': 'सामने, साइड और पीछे से',

  'checkin.title': 'हफ्ते का चेक-इन',
  'checkin.emptyTitle': 'हफ्ते में एक बार चेक-इन करें',
  'checkin.emptyBody': 'आपकी सबसे बड़ी जीत, क्या रुकावट आई, अगले हफ्ते का फोकस, आपके माप और फोटो। {coach} इसे देखकर यहीं जवाब देंगे।',

  'me.title': 'मैं',
  'me.privacyTitle': 'आपकी प्राइवेसी',
  'me.privacyBody': 'आपका डेटा सिर्फ आप और {coach} देख सकते हैं। दूसरे क्लाइंट इसे कभी नहीं देख सकते।',
  'me.dataTitle': 'आपका डेटा',
  'me.dataBody': 'आपने जो भी लॉग किया है वह डाउनलोड करें, या उसे डिलीट करने के लिए कहें।',
  'me.signOut': 'साइन आउट',
}
