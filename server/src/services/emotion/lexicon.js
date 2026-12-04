// Small hand-curated cue lexicon. Each cue carries a weight; phrases are matched as substrings
// on word boundaries. This is a transparent first-pass signal, not ground truth.
export const EMOTIONS = [
  'happiness', 'sadness', 'anger', 'anxiety', 'fear', 'loneliness',
  'frustration', 'excitement', 'confusion', 'disappointment', 'exhaustion', 'neutral',
];

export const LEXICON = {
  happiness: { 'happy': 1, 'glad': 1, 'grateful': 1, 'thankful': 1, 'good day': 1, 'great day': 1.2, 'love it': 1, 'proud': 1, 'relieved': 0.8, 'content': 0.7, 'smile': 0.7, 'nice': 0.4, 'wonderful': 1, 'feeling good': 1.2, 'enjoyed': 0.8, 'finally worked': 1 },
  sadness: { 'sad': 1.2, 'cry': 1.2, 'crying': 1.3, 'cried': 1.2, 'down': 0.5, 'depressed': 1.3, 'heartbroken': 1.5, 'miss her': 1, 'miss him': 1, 'miss them': 1, 'grief': 1.4, 'lost my': 1, 'hurts': 0.9, 'empty': 0.9, 'hopeless': 1.4, 'unhappy': 1.1, 'tears': 1, 'broke up': 1.1, 'passed away': 1.3, 'feel low': 1.1, 'miserable': 1.3 },
  anger: { 'angry': 1.3, 'furious': 1.5, 'pissed': 1.3, 'mad at': 1.2, 'hate': 1, 'rage': 1.4, 'unfair': 0.8, 'disrespect': 1, 'how dare': 1.3, 'sick of': 0.9, 'livid': 1.5, 'outraged': 1.4, 'screw': 0.8 },
  anxiety: { 'anxious': 1.4, 'anxiety': 1.3, 'worried': 1.2, 'worry': 1, 'nervous': 1.2, 'panic': 1.4, 'overthinking': 1.3, 'stressed': 1.1, 'stress': 0.9, 'what if': 0.8, 'can\'t stop thinking': 1.2, 'on edge': 1.2, 'uneasy': 1, 'racing thoughts': 1.4, 'deadline': 0.5, 'interview': 0.4, 'exam': 0.4 },
  fear: { 'scared': 1.4, 'afraid': 1.3, 'terrified': 1.6, 'fear': 1.1, 'frightened': 1.4, 'unsafe': 1.3, 'threatened': 1.3, 'danger': 1 },
  loneliness: { 'lonely': 1.6, 'alone': 1.1, 'no one': 1, 'nobody': 1, 'no friends': 1.5, 'isolated': 1.4, 'left out': 1.2, 'no one cares': 1.6, 'by myself': 0.8, 'don\'t belong': 1.3, 'invisible': 1, 'no one to talk': 1.6 },
  frustration: { 'frustrated': 1.5, 'frustrating': 1.4, 'annoyed': 1.2, 'annoying': 1.1, 'ugh': 1, 'argh': 1, 'doesn\'t work': 1, 'still not': 0.8, 'again': 0.3, 'stuck': 0.9, 'fed up': 1.3, 'irritated': 1.2, 'keeps failing': 1.2, 'tried everything': 1.2, 'why won\'t': 1 },
  excitement: { 'excited': 1.5, 'can\'t wait': 1.5, 'amazing': 1, 'awesome': 1, 'so pumped': 1.5, 'thrilled': 1.5, 'yay': 1.2, 'woohoo': 1.4, 'omg': 0.7, 'finally': 0.5, 'got the job': 1.5, 'got in': 1, 'stoked': 1.4, 'incredible': 1 },
  confusion: { 'confused': 1.5, 'don\'t understand': 1.4, 'doesn\'t make sense': 1.4, 'not sure': 0.7, 'lost': 0.5, 'how do i': 0.6, 'what does': 0.5, 'unclear': 1, 'makes no sense': 1.4, 'no idea': 0.9, 'which one': 0.4, 'explain': 0.4 },
  disappointment: { 'disappointed': 1.5, 'let down': 1.4, 'expected more': 1.2, 'didn\'t get': 0.9, 'rejected': 1.3, 'rejection': 1.3, 'fell through': 1.2, 'wasted': 0.8, 'not good enough': 1.2, 'failed': 1, 'didn\'t make it': 1.2, 'bummed': 1.2 },
  exhaustion: { 'exhausted': 1.6, 'tired': 1, 'burnt out': 1.7, 'burned out': 1.7, 'burnout': 1.6, 'drained': 1.5, 'no energy': 1.4, 'can\'t keep up': 1.3, 'so much to do': 1, 'overwhelmed': 1.3, 'worn out': 1.5, 'can\'t anymore': 1.3, 'need a break': 1.1, 'sleep': 0.4 },
};

export const NEGATIONS = ['not', 'never', 'no longer', 'don\'t', 'dont', 'isn\'t', 'wasn\'t', 'not really', 'hardly'];

export const SARCASM_CUES = [/\byeah,? right\b/i, /\boh great\b/i, /\bjust great\b/i, /\bwhat a surprise\b/i, /\bas if\b/i, /\bso fun\b.*\b(not|lol)\b/i, /\bthanks a lot\b/i, /\blove that for me\b/i, /\bjust what i needed\b/i];

export const INTENT_CUES = {
  advice: [/\bwhat should i\b/i, /\bhow (do|can|should) i\b/i, /\bany (tips|advice|ideas)\b/i, /\bhelp me (figure|decide|plan|fix)\b/i, /\bwhat would you do\b/i, /\bshould i\b/i, /\bsteps?\b/i],
  listen: [/\bjust (need|want) to (vent|talk|rant)\b/i, /\bdon'?t (want|need) advice\b/i, /\bjust listen\b/i, /\bneed to get this off my chest\b/i, /\bi just want someone to\b/i],
  learn: [/\bexplain\b/i, /\bwhat is\b/i, /\bhow does\b/i, /\bteach me\b/i, /\bwhat'?s the difference\b/i, /\bwhy does\b/i, /```/],
  honesty: [/\bbe honest\b/i, /\bbrutally honest\b/i, /\breality check\b/i, /\bam i (wrong|overreacting|crazy)\b/i, /\btell me the truth\b/i, /\bwas i (wrong|right)\b/i],
  motivation: [/\bmotivat/i, /\bcan'?t (get|make) myself\b/i, /\bprocrastinat/i, /\bpush me\b/i, /\bkeep going\b/i, /\bgive up\b/i],
};
