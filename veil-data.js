// The Decan Ledger — reference data for technique, contact-map, timing, and
// text-first reading. No code, no network, nothing personal.
//
// Correspondence convention (stated plainly, because traditions differ):
// Golden Dawn-style attributions as used by Rider-Waite-Smith readers.
//  - Major Arcana: zodiac sign, planet, or element per the Golden Dawn
//    table (Fool = Air, Hanged Man = Water, Judgement = Fire; the later
//    Uranus/Neptune/Pluto links are noted but the element leads).
//  - Numbered cards 2–10: the 36 decans with Chaldean rulers, starting
//    2 of Wands = Mars in Aries I and running in zodiac order.
//  - Courts: King/Queen/Knight hold 30° spans that start 20° into one
//    sign and end 20° into the next, matched to the card's own name and
//    picture, following Book T: the mounted court Book T calls Knight
//    takes the Knight's span, and the enthroned King takes the King's.
//    Tables that map by Golden Dawn office and rank (Knight/Queen/
//    Prince) swap the King and Knight spans; the Queens are the same
//    either way. That choice is disclosed wherever courts are explained.
//    Pages and Aces are given the three
//    signs of their element here — this site's broad reference grouping,
//    not Book T — too broad for contact claims, so the contact map shows
//    them for reference and never sends them to AI as contacts.
//  - Dignity elements for planetary Majors are this site's working table:
//    Magician Air, High Priestess Water, Empress Earth, Wheel Fire,
//    Tower Fire, Sun Fire, World Earth.
// Long descriptions below are original plain-language descriptions of the
// standard Rider-Waite-Smith imagery and what the card is usually read as.
// They are written for text-first and screen-reader use, not copied from
// any book.
(function(){
  const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const SIGN_ELEMENT = {Aries:'Fire',Taurus:'Earth',Gemini:'Air',Cancer:'Water',Leo:'Fire',Virgo:'Earth',Libra:'Air',Scorpio:'Water',Sagittarius:'Fire',Capricorn:'Earth',Aquarius:'Air',Pisces:'Water'};
  const SUIT_ELEMENT = {wands:'Fire',cups:'Water',swords:'Air',pentacles:'Earth'};

  // [name, number, dignity element, correspondence type, correspondence, later link]
  const MAJORS = [
    ['The Fool',0,'Air','element','Air','Uranus'],
    ['The Magician',1,'Air','planet','Mercury',''],
    ['The High Priestess',2,'Water','planet','Moon',''],
    ['The Empress',3,'Earth','planet','Venus',''],
    ['The Emperor',4,'Fire','sign','Aries',''],
    ['The Hierophant',5,'Earth','sign','Taurus',''],
    ['The Lovers',6,'Air','sign','Gemini',''],
    ['The Chariot',7,'Water','sign','Cancer',''],
    ['Strength',8,'Fire','sign','Leo',''],
    ['The Hermit',9,'Earth','sign','Virgo',''],
    ['Wheel of Fortune',10,'Fire','planet','Jupiter',''],
    ['Justice',11,'Air','sign','Libra',''],
    ['The Hanged Man',12,'Water','element','Water','Neptune'],
    ['Death',13,'Water','sign','Scorpio',''],
    ['Temperance',14,'Fire','sign','Sagittarius',''],
    ['The Devil',15,'Earth','sign','Capricorn',''],
    ['The Tower',16,'Fire','planet','Mars',''],
    ['The Star',17,'Air','sign','Aquarius',''],
    ['The Moon',18,'Water','sign','Pisces',''],
    ['The Sun',19,'Fire','planet','Sun',''],
    ['Judgement',20,'Fire','element','Fire','Pluto'],
    ['The World',21,'Earth','planet','Saturn','']
  ];

  // 36 decans in zodiac order: [card, sign, decan 1-3, Chaldean ruler]
  const DECANS = [
    ['Two of Wands','Aries',1,'Mars'],['Three of Wands','Aries',2,'Sun'],['Four of Wands','Aries',3,'Venus'],
    ['Five of Pentacles','Taurus',1,'Mercury'],['Six of Pentacles','Taurus',2,'Moon'],['Seven of Pentacles','Taurus',3,'Saturn'],
    ['Eight of Swords','Gemini',1,'Jupiter'],['Nine of Swords','Gemini',2,'Mars'],['Ten of Swords','Gemini',3,'Sun'],
    ['Two of Cups','Cancer',1,'Venus'],['Three of Cups','Cancer',2,'Mercury'],['Four of Cups','Cancer',3,'Moon'],
    ['Five of Wands','Leo',1,'Saturn'],['Six of Wands','Leo',2,'Jupiter'],['Seven of Wands','Leo',3,'Mars'],
    ['Eight of Pentacles','Virgo',1,'Sun'],['Nine of Pentacles','Virgo',2,'Venus'],['Ten of Pentacles','Virgo',3,'Mercury'],
    ['Two of Swords','Libra',1,'Moon'],['Three of Swords','Libra',2,'Saturn'],['Four of Swords','Libra',3,'Jupiter'],
    ['Five of Cups','Scorpio',1,'Mars'],['Six of Cups','Scorpio',2,'Sun'],['Seven of Cups','Scorpio',3,'Venus'],
    ['Eight of Wands','Sagittarius',1,'Mercury'],['Nine of Wands','Sagittarius',2,'Moon'],['Ten of Wands','Sagittarius',3,'Saturn'],
    ['Two of Pentacles','Capricorn',1,'Jupiter'],['Three of Pentacles','Capricorn',2,'Mars'],['Four of Pentacles','Capricorn',3,'Sun'],
    ['Five of Swords','Aquarius',1,'Venus'],['Six of Swords','Aquarius',2,'Mercury'],['Seven of Swords','Aquarius',3,'Moon'],
    ['Eight of Cups','Pisces',1,'Saturn'],['Nine of Cups','Pisces',2,'Jupiter'],['Ten of Cups','Pisces',3,'Mars']
  ];

  // Court spans as [start longitude, end longitude] going forward through
  // the zodiac (end may be less than start when the span crosses 0° Aries).
  // Longitudes: Aries 0, Taurus 30, Gemini 60, Cancer 90, Leo 120,
  // Virgo 150, Libra 180, Scorpio 210, Sagittarius 240, Capricorn 270,
  // Aquarius 300, Pisces 330.
  const COURT_SPANS = {
    'King of Wands':[110,140],       // 20° Cancer – 20° Leo
    'Queen of Wands':[350,20],       // 20° Pisces – 20° Aries
    'Knight of Wands':[230,260],     // 20° Scorpio – 20° Sagittarius
    'King of Cups':[200,230],        // 20° Libra – 20° Scorpio
    'Queen of Cups':[80,110],        // 20° Gemini – 20° Cancer
    'Knight of Cups':[320,350],      // 20° Aquarius – 20° Pisces
    'King of Swords':[290,320],      // 20° Capricorn – 20° Aquarius
    'Queen of Swords':[170,200],     // 20° Virgo – 20° Libra
    'Knight of Swords':[50,80],     // 20° Taurus – 20° Gemini
    'King of Pentacles':[20,50],     // 20° Aries – 20° Taurus
    'Queen of Pentacles':[260,290],  // 20° Sagittarius – 20° Capricorn
    'Knight of Pentacles':[140,170],  // 20° Leo – 20° Virgo
  };
  // Pages and Aces: the three signs of their element (a quadrant, broad).
  const QUADRANTS = {
    wands:['Aries','Leo','Sagittarius'], cups:['Cancer','Scorpio','Pisces'],
    swords:['Gemini','Libra','Aquarius'], pentacles:['Taurus','Virgo','Capricorn']
  };

  const LONG_DESCRIPTIONS = {
    'The Fool':'A young traveller in bright clothes steps toward the edge of a cliff, face turned up to the sun, a small bag on a stick over one shoulder and a white dog at their heels. Read as beginnings, trust, and a leap taken before all the facts are in; reversed, the leap is careless or the timing is off.',
    'The Magician':'A figure stands at a table that holds a wand, cup, sword, and pentacle, one hand raised to the sky holding a wand and the other pointing at the ground, flowers overhead and an infinity sign above their head. Read as skill, focus, and turning an idea into something real; reversed, scattered effort or sleight of hand.',
    'The High Priestess':'A seated woman in blue robes holds a partly hidden scroll between a black pillar and a white one, a veil of pomegranates behind her and a crescent moon at her feet. Read as intuition, patience, and knowledge not yet spoken; reversed, ignoring your own inner signal or secrets surfacing badly.',
    'The Empress':'A crowned woman sits on cushions in a wheat field, trees and a waterfall behind her, a heart-shaped shield at her side. Read as growth, comfort, creativity, and care that feeds things; reversed, smothering, neglect of yourself, or a creative block.',
    'The Emperor':'An older bearded man in armour sits on a stone throne carved with ram heads, holding an orb and sceptre, bare mountains behind him. Read as structure, authority, and steady rules; reversed, rigidity, control for its own sake, or a missing backbone.',
    'The Hierophant':'A robed teacher sits between two pillars, one hand raised in blessing, two acolytes kneeling in front and crossed keys at his feet. Read as tradition, teaching, institutions, and shared beliefs; reversed, questioning the rules or advice that does not fit you.',
    'The Lovers':'A man and a woman stand unclothed under a large angel with outspread wings, a tree of flames behind him and a tree with a serpent behind her. Read as a real choice, union, and values lining up; reversed, a mismatch, temptation, or a decision avoided.',
    'The Chariot':'An armoured driver stands in a stone chariot under a starry canopy, pulled by a black sphinx and a white one facing different ways. Read as willpower, direction, and winning by holding the reins; reversed, losing control or charging in the wrong direction.',
    'Strength':'A woman in white gently holds a lion\u2019s jaws, flowers in her hair and an infinity sign above her head. Read as quiet courage, patience, and influence without force; reversed, self-doubt or raw reactions running the show.',
    'The Hermit':'An old cloaked figure stands alone on a snowy peak, holding a lantern with a star inside it and leaning on a staff. Read as solitude, study, and looking for your own answer; reversed, isolation that has gone on too long or refusing help.',
    'Wheel of Fortune':'A great wheel turns in the clouds with letters and symbols on it, a sphinx on top, a serpent going down one side, a jackal-headed figure rising on the other, and four winged creatures reading in the corners. Read as cycles, luck, and a turn you did not schedule; reversed, a run of bad timing or resisting the turn.',
    'Justice':'A crowned figure sits between pillars holding an upright sword in one hand and balanced scales in the other. Read as fairness, cause and effect, and decisions made on the record; reversed, bias, an unfair outcome, or avoiding accountability.',
    'The Hanged Man':'A man hangs upside down by one foot from a wooden frame, the other leg crossed behind it, hands behind his back and a halo around his calm head. Read as a pause, surrender, and seeing things from the other side; reversed, stalling or a sacrifice that buys nothing.',
    'Death':'A skeleton in black armour rides a white horse past a fallen king, a bishop, a young woman, and a child, carrying a black banner with a white flower while the sun rises between two towers. Read as an ending that clears ground, not usually a literal death; reversed, clinging to what is already over.',
    'Temperance':'A winged angel stands with one foot in a pool and one on land, pouring water back and forth between two cups, irises at the bank and a path to distant mountains. Read as blending, moderation, and steady repair; reversed, excess or ingredients that will not mix yet.',
    'The Devil':'A horned, bat-winged figure looms over a man and a woman with small horns, chains around their necks that look loose enough to lift off — a common reading of the picture, not something the picture proves. Read as attachment, habit, and a bargain that costs more than it gives; reversed, loosening the chain or seeing the trap clearly.',
    'The Tower':'Lightning strikes a tall stone tower on a rock, its crown blown off, flames in the windows, and two people falling headfirst. Read as a sudden break in something built on a bad assumption; reversed, a delayed collapse or quietly rebuilding after one.',
    'The Star':'A naked woman kneels by a pool under one large star and seven smaller ones, pouring water onto the land and into the pool, a bird in a tree behind her. Read as hope, calm after trouble, and honest renewal; reversed, discouragement or hope that needs protecting.',
    'The Moon':'A full moon with a face hangs over two towers, a dog and a wolf howling below, and a crayfish climbing out of a pool onto a winding path. Read as uncertainty, dreams, and things not yet clear; reversed, confusion lifting or anxiety that was bigger than the facts.',
    'The Sun':'A naked child on a white horse waves a red banner under a huge sun, sunflowers and a garden wall behind them. Read as clarity, warmth, and plain good news; reversed, the same good thing delayed, dimmed, or hard to enjoy.',
    'Judgement':'An angel blows a long trumpet in the clouds while grey people rise from coffins floating on water, arms raised. Read as a calling, a reckoning, and a second chance you have to answer; reversed, self-doubt or ignoring the call.',
    'The World':'A dancer wrapped in a purple sash floats inside a green wreath, holding a wand in each hand, with a person, an eagle, a lion, and a bull in the corners. Read as completion, integration, and a cycle finished well; reversed, loose ends or a finish line moved.',
    'Ace of Wands':'A hand comes out of a cloud holding a sprouting wooden staff, leaves falling around it, a castle and river below. Read as a spark, a new drive, or an offer of energy; reversed, a false start or energy with nowhere to go.',
    'Two of Wands':'A person on a castle roof holds a small globe in one hand and a tall staff in the other, a second staff fixed to the wall, sea and mountains ahead. Read as planning, choosing a direction, and wanting more than the current view; reversed, indecision or plans kept too small.',
    'Three of Wands':'A cloaked figure stands on a cliff between three planted staves, watching ships sail out to sea. Read as expansion, waiting on what you already launched, and early returns; reversed, delays or a venture that needs rethinking.',
    'Four of Wands':'Four staves hold up a garland of flowers and fruit, two people celebrating beneath it with a castle behind. Read as a milestone, homecoming, and a stable happy pause; reversed, a celebration that feels flat or foundations still shaky.',
    'Five of Wands':'Five young people swing staves at each other in a tangle, nobody clearly winning. Read as competition, friction, and too many people talking at once; reversed, conflict avoided or finally settling down.',
    'Six of Wands':'A rider wearing a laurel wreath carries a staff with a wreath on it, a crowd walking alongside with raised staves. Read as recognition, a win others can see, and confidence; reversed, a private win, doubt, or praise that does not land.',
    'Seven of Wands':'A person on high ground grips a staff with both hands, six other staves pushing up at them from below, wearing two different shoes. Read as defending your position against pressure; reversed, feeling overwhelmed or picking the wrong hill.',
    'Eight of Wands':'Eight staves fly in parallel through a clear sky over a river and green land, all pointing the same way. Read as speed, messages, and things moving at last; reversed, delays, mixed signals, or haste that overshoots.',
    'Nine of Wands':'A bandaged person leans on a staff in front of a fence of eight more staves, watching for the next problem. Read as persistence near the end and guardedness earned the hard way; reversed, exhaustion or defences that keep out help too.',
    'Ten of Wands':'A person bent double carries a bundle of ten staves toward a town, face hidden by the load. Read as too much responsibility taken on at once; reversed, putting some of it down or a load that finally breaks the routine.',
    'Page of Wands':'A young person in a patterned tunic stands in a dry landscape holding a tall staff with both hands, looking up at its sprouting top. Read as curiosity, good news, and a beginner\u2019s enthusiasm; reversed, restlessness or an idea dropped early.',
    'Knight of Wands':'An armoured knight on a rearing horse charges forward holding a staff, pyramids in the distance. Read as bold action, travel, and heat; reversed, recklessness, delays, or a charge that fizzles.',
    'Queen of Wands':'A crowned woman sits on a throne carved with lions, holding a staff and a sunflower, a black cat at her feet. Read as warmth, confidence, and social command; reversed, jealousy, burnout, or confidence that needs rebuilding.',
    'King of Wands':'A crowned man leans forward on a throne decorated with lions and salamanders, holding a sprouting staff, a small lizard nearby. Read as leadership, vision, and honest drive; reversed, impatience or authority used as a blunt instrument.',
    'Ace of Cups':'A hand from a cloud holds a golden cup overflowing into a pool of lotuses, a dove dropping a wafer into it. Read as new feeling, love, or creative flow; reversed, an empty cup or emotion held back.',
    'Two of Cups':'A man and a woman face each other exchanging cups, a caduceus with a lion\u2019s head rising between them. Read as partnership, mutual respect, and an agreement between equals; reversed, a rift or an unbalanced exchange.',
    'Three of Cups':'Three women dance in a circle raising their cups together, fruit and flowers around their feet. Read as friendship, celebration, and people who are glad for you; reversed, gossip, a crowd that drains you, or a cancelled get-together.',
    'Four of Cups':'A person sits under a tree with arms crossed, three cups in front of them and a fourth offered by a hand from a cloud that they are not looking at. Read as boredom, apathy, and a missed offer; reversed, waking up to what is being offered.',
    'Five of Cups':'A cloaked figure stares at three spilled cups while two full cups stand behind them, a river and bridge beyond. Read as grief and focusing on the loss; reversed, acceptance and turning toward what remains.',
    'Six of Cups':'In an old courtyard, one child hands another a cup full of flowers, five more flower-filled cups around them. Read as memory, kindness, and simple pleasures; reversed, living in the past or nostalgia with a catch.',
    'Seven of Cups':'A silhouetted person faces seven cups floating in clouds, holding a castle, jewels, a wreath, a dragon, a glowing figure, a snake, and a veiled shape. Read as choices, fantasy, and wishful thinking; reversed, clarity about which option is real.',
    'Eight of Cups':'A cloaked figure walks away at night from eight stacked cups, leaning on a staff, moon and mountains ahead. Read as leaving something that no longer feeds you; reversed, staying too long or drifting without a destination.',
    'Nine of Cups':'A satisfied person sits with arms crossed in front of a curved table holding nine golden cups. Read as contentment and a wish that came through; reversed, indulgence or satisfaction that is only surface deep.',
    'Ten of Cups':'A couple with their arms around each other and two playing children look at a rainbow of ten cups over a house and river. Read as family happiness and emotional arrival; reversed, tension at home or a picture that does not match the inside.',
    'Page of Cups':'A young person in a floral tunic stands by the sea holding a cup with a fish poking out of it, looking at it in surprise. Read as a tender message, imagination, and emotional news; reversed, moodiness or a creative idea kept private.',
    'Knight of Cups':'A knight on a calm white horse rides slowly, holding a cup out in front of him like an offering. Read as romance, charm, and following the heart; reversed, mood swings or an offer that is mostly talk.',
    'Queen of Cups':'A crowned woman sits on a stone throne at the water\u2019s edge, holding an ornate closed cup and looking at it closely. Read as empathy, intuition, and calm emotional depth; reversed, absorbing everyone else\u2019s feelings or withdrawn moods.',
    'King of Cups':'A crowned man sits on a throne floating on rough sea, holding a cup and a sceptre, a ship and a jumping fish behind him. Read as emotional steadiness and kind authority; reversed, suppressed feelings or calm used as a mask.',
    'Ace of Swords':'A hand from a cloud grips an upright sword topped with a crown and wreaths, mountains below. Read as a clear idea, truth, and a decisive cut; reversed, confusion or a truth used to wound.',
    'Two of Swords':'A blindfolded woman sits by the sea holding two crossed swords against her shoulders, a crescent moon overhead. Read as a stalemate and a decision being postponed; reversed, the blindfold coming off or information forcing the choice.',
    'Three of Swords':'A red heart hangs in a stormy sky pierced by three swords, rain falling around it. Read as heartbreak, hard words, and a clean painful truth; reversed, healing that is slow or pain being rehearsed.',
    'Four of Swords':'A knight lies still on a tomb in a church, hands folded, one sword beneath him and three hanging on the wall. Read as rest, recovery, and a deliberate pause; reversed, restlessness or getting back up too soon.',
    'Five of Swords':'A smirking person gathers swords while two defeated figures walk away under a torn, windy sky. Read as a hollow win and conflict that costs goodwill; reversed, making amends or refusing a pointless fight.',
    'Six of Swords':'A ferryman poles a boat carrying a cloaked adult, a child, and six upright swords from rough water toward calm. Read as a quiet transition away from trouble; reversed, a delayed departure or baggage carried along.',
    'Seven of Swords':'A person tiptoes away from a camp carrying five swords, glancing back at the two left planted in the ground. Read as deception, avoidance, secrecy, or getting away with something — strategy at its kindest; reversed, being found out or coming clean.',
    'Eight of Swords':'A blindfolded, loosely bound woman stands among eight planted swords on wet ground, a castle behind her. Read as feeling trapped by your own assumptions; reversed, seeing the way out and loosening the ropes.',
    'Nine of Swords':'A person sits up in bed at night with their face in their hands, nine swords hanging on the dark wall above. Read as anxiety, guilt, and 3 a.m. thinking; reversed, the worry easing or finally being spoken aloud.',
    'Ten of Swords':'A person lies face down on a shore with ten swords in their back, a red cloth over them and sunrise on the horizon. Read as a painful ending that is at least finished; reversed, recovery beginning or refusing to accept it is over.',
    'Page of Swords':'A young person on windy high ground holds a sword up with both hands, looking back over one shoulder, birds and clouds rushing past. Read as curiosity, vigilance, and sharp questions; reversed, gossip or words swung without aim.',
    'Knight of Swords':'An armoured knight charges at full gallop with sword raised, trees bent by wind and birds scattering. Read as fast, direct action and blunt truth; reversed, haste, arguments, or charging past the point.',
    'Queen of Swords':'A crowned woman sits on a stone throne carved with butterflies, one hand raised and an upright sword in the other, clouds behind her. Read as clear sight, honesty, and boundaries; reversed, coldness or judgement sharpened by old hurt.',
    'King of Swords':'A stern crowned man sits facing forward holding an upright sword, butterflies and crescent moons carved on his throne. Read as logic, fairness, and intellectual authority; reversed, manipulation or rules without mercy.',
    'Ace of Pentacles':'A hand from a cloud holds a large gold coin over a garden with a flowered archway and a path to mountains. Read as a concrete opportunity, money, or a healthy start; reversed, a missed chance or a shaky financial beginning.',
    'Two of Pentacles':'A person dances while juggling two coins looped in an infinity ribbon, tall waves and ships behind them. Read as balancing priorities and staying flexible; reversed, dropped balls or money stretched too thin.',
    'Three of Pentacles':'A stonemason at work in a cathedral talks with two people, one of them holding the plans, three coins set into the arch above. Read as teamwork, craft, and being paid for skill; reversed, poor collaboration or work that goes unrecognised.',
    'Four of Pentacles':'A crowned person sits outside a city clutching a coin to their chest, one on their head and two under their feet. Read as saving, control, and holding on tight; reversed, loosening the grip or fear of loss running things.',
    'Five of Pentacles':'Two poor, injured people trudge through snow past a lit church window with five coins in the stained glass. Read as hardship, feeling left out in the cold, and help nearby but unasked; reversed, recovery and finding the open door.',
    'Six of Pentacles':'A well-dressed person holds balanced scales and drops coins into a beggar\u2019s hands, another beggar waiting. Read as generosity, fair exchange, and help given or received; reversed, strings attached or an uneven bargain.',
    'Seven of Pentacles':'A farmer leans on a hoe looking at a bush where seven coins grow among the leaves. Read as patience, assessment, and waiting on a long investment; reversed, impatience or effort poured into the wrong crop.',
    'Eight of Pentacles':'A craftsperson sits at a bench hammering a coin, finished coins hung in a row beside them, town in the distance. Read as practice, skill-building, and absorbed work; reversed, drudgery, perfectionism, or cutting corners.',
    'Nine of Pentacles':'A well-dressed woman stands in a vineyard of ripe grapes with a hooded falcon on her glove, nine coins among the vines. Read as self-reliance, comfort earned, and enjoying your own garden; reversed, dependence or comfort that feels lonely.',
    'Ten of Pentacles':'Under a stone archway with ten coins, an old man with dogs watches a couple and child in a prosperous town. Read as legacy, family resources, and long-term security; reversed, family money friction or security that is only on paper.',
    'Page of Pentacles':'A young person stands in a green field holding a gold coin up with both hands, studying it closely. Read as study, a practical offer, and a careful beginner; reversed, procrastination or news about money delayed.',
    'Knight of Pentacles':'An armoured knight sits still on a heavy black horse in a ploughed field, holding a coin out in front of him. Read as reliability, routine, and slow steady work; reversed, stuckness or routine that has gone stale.',
    'Queen of Pentacles':'A crowned woman sits on a carved throne in a flowering landscape, holding a large coin in her lap, a rabbit nearby. Read as practical care, resourcefulness, and a well-run home; reversed, neglecting yourself while managing everything else.',
    'King of Pentacles':'A crowned man in robes patterned with grapes sits among vines and a castle, one foot on a stone, holding a coin and sceptre, a bull carved on his throne. Read as material competence, business sense, and generosity from surplus; reversed, stubbornness or worth measured only in money.'
  };

  globalThis.VeilData = { SIGNS, SIGN_ELEMENT, SUIT_ELEMENT, MAJORS, DECANS, COURT_SPANS, QUADRANTS, LONG_DESCRIPTIONS };
})();
