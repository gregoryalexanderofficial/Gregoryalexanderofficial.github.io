/* =====================================================================
   butterfly-sim.js — the laboratory animal, extracted.
   The sim core of butterfly-f-worlds.html, lifted out of the page so
   the same code runs in two hosts: the laboratory page (which renders
   it) and the gymnasium's headless runner (which trains against it).
   The core touches no DOM and no wall clock. Everything it needs from
   its host arrives through `env`:
     env.now()        the clock (page: performance.now; runner: virtual)
     env.rand()       the random source (page: Math.random; runner: seeded)
     env.W(), env.H() the stage size in px
     env.cardSize()   the sky card's {w,h} (the box perch rides its edge)
     env.boxRect()    optional: the box element's real rect {left, top,
                      width, height}; when supplied, the box perch rides
                      that rect instead of the centred card computation
                      (env.boxFrac / env.boxDy tune the seat: 0.68 / -4)
     env.drawer(name) {open, pinned, rect} | null   (the menus)
     env.drawers()    {name: {open, pinned, rect}}
     env.surfaces()   [rect, ...] the surfaces out in the room just now
     env.cardSize()   as above
     env.defer(fn)    run fn on the host's next frame
     env.wallText()   a wall-clock string for the sentinel's log line
     env.emit(type, data)  view events: 'seen', 'goal', 'cardOpen',
        'cardClose', 'world', 'grav', 'tele', 'burst', 'layout',
        'closeDrawersSoft', 'drawerHousekeep',
        'perchRetiring', 'perchDeparted' (the release door)
   ===================================================================== */
'use strict';
function createButterflySim(env){
  var cardOpen=false;
  var lastCyc=0;   /* the wing-cycle phase memory simStep carries between beats */
  function inRect(r,x,y){ return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom; }

  function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
  var speciesKey='monarch', skinKey='monarch-photo';
  var px=-9999, py=-9999, tx=env.W()/2, ty=env.H()/2, bx=tx, by=ty, seen=false, t0=env.now();
  var mode='follow', flyStart=-99999;
  function aim(x,y,isDown){
    lastInteract=env.now();
    if(isDown&&ownThing){
      /* a press, during its own time: what the press means is
         decided by the click it becomes. A summons (a click on a
         thing) ends its own time; a point at the empty sky is a
         recommendation, and does not. So the handover is deferred
         until the click resolves — the summons entries and skyTap
         each settle it, and revokeTick settles a press that became
         nothing. Volition is likewise left alone until the click
         declares itself. */
      pendingRevoke=true; pendingRevokeAt=env.now();
      lastEngage=env.now();
    } else {
      noteEngage();
      /* a volition flight that began at a perch is the animal's own
         business: the light does not call it back mid-flutter (and
         never makes it chase — see tenacity in wanderTick). The
         light still interrupts a wander that began unperched. */
      if(!wanderFromPerch) cancelWander();
    }
    px=x; py=y; tx=x; ty=y;
    if(!seen){ bx=x; by=y; vx=0; vy=0; seen=true; }
    env.emit('seen');
    /* perch tenacity: movement of the light never dislodges a
       perched animal. The light may roam and illuminate what it
       likes; a perched butterfly leaves only when a click on a
       thing summons it somewhere new, or when its own volition
       lifts it (see the dwell in wanderTick). A click on the
       empty sky is a recommendation, and never summons it off. */
  }
  /* the light is tracked in the capture phase, on the way down, so
     no panel can swallow the pointer. (Drawer-era bug, measured:
     the fixture-era block below stopped pointer events at the
     panels, so this listener never fired while the pointer was
     over one — the light froze at the panel's edge, the animal
     hovered at the stale target, and over the telemetry panel,
     where the page's cursor:none has no exception, the visitor
     was left with no visible pointer at all.) */
  /* ============ the two realms of the pointer ============
     Greg's architecture: the light is not part of the sky's
     painting. It is a separate mechanism on its own top layer,
     tracked at window level, and it lives in two realms. In the
     sky it IS the cursor — the native arrow is hidden — and the
     animal follows it. Over a menu (any drawer, the map panel)
     it hands over: the ordinary arrow appears and does the
     choosing (see the cursor rules in the CSS), and the light
     rides along dimmed and softened, a companion rather than the
     working pointer. The animal keeps following the light's
     stage coordinates across the boundary, so its flight stays
     continuous while the visitor works a menu. The handover is
     a single state, set from pointer boundary events and
     reconciled against the element actually under the light, so
     a drawer sliding under a stationary pointer (a tab click,
     an Esc) cannot leave the realms out of step. */
  function boxPerch(){
    if(env.boxRect){ var br=env.boxRect(); if(br) return { x: br.left + br.width*(env.boxFrac!=null?env.boxFrac:0.68), y: br.top + (env.boxDy!=null?env.boxDy:-4) }; }
    var cs=env.cardSize(), w=cs.w, h=cs.h;
    /* the settled perch: on the top edge, 68% of the width from the left,
       the anchor 4px above the edge line so the edge passes under the thorax */
    return { x: env.W()/2 - w/2 + w*0.68, y: env.H()/2 - h/2 - 4 };
  }
  function startFlight(summoned){ if(retireBlocksBox()) return; flyStart=env.now(); flightSummoned=!!summoned; flyDest={box:true}; flyDestName='the box'; restPos=null;
    var bpN=boxPerch(); flyDest.wp=northWaypoint(bpN.x,bpN.y); flyDest.wpDone=false; flyDest.wpF=1; flyDest.wpT0=env.now();
    mode='fly'; }
  /* ===== 3I/ATLAS — the visitor's card, kept apart on purpose =====
     This entry is dated and will go stale: the comet travels.
     When its status is refreshed, edit ONLY this block (and
     COMET_3I_POS beside the sky data below): the dot's place on
     the plate and this card are the whole of its presence here. */
  var COMET_3I_CARD={
    t:"3I/ATLAS \u2014 the visitor",
    b:"Status as of December 5, 2026.\n\nA comet from another star's system, the third interstellar object ever seen passing through ours. Tonight it stands in Gemini: about 13.2 AU from Earth, some 1.97 billion kilometers, its light nearly two hours old when it arrives. It is moving at about 59 kilometers per second relative to the Sun on a path bent too little by the Sun's gravity ever to return. No eye and no backyard telescope can see it now: it shines near magnitude 25, ten million times too faint. This dot is not a sighting. It is a knowing.\n\nIt was found on July 1, 2025, by the ATLAS survey in Chile, coming from the direction of the galactic center. It passed Mars in October 2025, rounded the Sun, passed Earth at a respectful 1.8 AU that December, and swung by Jupiter in March 2026. Telescopes listened for any sign of technology and heard only a comet. In late 2025 the Webb telescope tasted its breath and found methane, the first methane ever detected on an interstellar object, buried ice older than our solar system, exhaling as the Sun warmed it. It is leaving now, and it will not come back."
  };
  var SKY_INFO={
    "Ursa Major \u2014 the Great Bear":{ t:"Ursa Major \u2014 the Great Bear", b:"The Great Bear. Its seven brightest stars form the Plough, or Big Dipper: a bowl of four and a handle of three. Five of the seven were born together and still travel together through the galaxy; the two end stars, Dubhe and Alkaid, are strangers passing through the pattern. Follow the bowl's two front stars, Merak and Dubhe, the Pointers, five times their own gap, and you land on Polaris.\n\nAncient note: In India these seven are the Saptarishi, the Seven Sages of the Vedas, and a whole calendar was once reckoned by their slow circuit. Their Arabic names describe a bear's body: Dubhe is the bear's back, Merak its loins, Phecda its thigh, Megrez the root of its tail.\n\nCutting edge: In May 2023 a star exploded in the Pinwheel Galaxy, which lies in this constellation near the handle's end: supernova SN 2023ixf, the closest supernova of the decade, about 21 million light-years away, caught within a day of its first light." },
    "Cassiopeia \u2014 the W":{ t:"Cassiopeia \u2014 the W", b:"The vain queen of Ethiopia, set in the sky in a W of five bright stars, circling the pole forever without setting. Her constellation holds the richest stretch of the northern Milky Way on this plate.\n\nAncient note: In Greek myth Cassiopeia boasted of her beauty against the sea nymphs, and the royal family's whole story is written around her: her husband Cepheus beside her on this plate, her daughter Andromeda chained below the square of Pegasus, far south of this chart. In 1572 a new star blazed in Cassiopeia, Tycho Brahe's supernova, brighter than Venus, and helped break the old idea of an unchanging heaven.\n\nCutting edge: Cassiopeia A, the wreck of a star that exploded about 11,000 light-years away, its light reaching Earth only some 340 years ago, is the most studied supernova remnant in the sky. In 2023 the Webb telescope imaged it and revealed a strange green loop astronomers named the Green Monster; in 2024, Webb and Chandra together showed it is the blast wave striking gas the star shed before it died." },
    "Cygnus \u2014 the Swan":{ t:"Cygnus \u2014 the Swan", b:"The Swan, flying down the Milky Way, its long cross of stars also called the Northern Cross. Deneb marks the tail, Albireo the beak, Sadr the heart. Its wings are uneven: the wing toward Lyra reaches nearly twice as far as the other.\n\nAncient note: The star names are an Arabic anatomy lesson: Deneb means the tail, Sadr the chest or breast, Gienah the wing. Delta Cygni belonged to an old Arabic asterism called al-Fawaris, the Riders.\n\nCutting edge: Cygnus stands in the most scrutinized patch of the northern sky: NASA's Kepler mission stared at the Cygnus-Lyra border for four years and found thousands of planets there. The swan's stars are also the pole's future: Deneb will be the nearest bright star to the pole around the year 9800, and Delta Cygni a truer pole star around 11,250." },
    "Lyra \u2014 the Lyre":{ t:"Lyra \u2014 the Lyre", b:"Orpheus's lyre, a small parallelogram hanging from brilliant Vega, fifth brightest star in Earth's sky. Small as it is, Lyra holds one of the most photographed objects in astronomy.\n\nAncient note: Vega and Altair, on opposite sides of the Milky Way, are the Weaver Girl and the Cowherd of Chinese legend, parted lovers who may meet one night a year, on the seventh night of the seventh month, when magpies bridge the river of stars. The festival is Qixi, celebrated for over two thousand years. Vega's own name is Arabic: al-nasr al-waqi, the falling eagle.\n\nCutting edge: The Ring Nebula, a dead sun's shed shell, lies between Sheliak and Sulafat in this little figure. Webb imaged it in 2023 in unprecedented detail, and in 2025 astronomers found a dusty disk around its central star. Gaia puts the Ring at about 2,570 light-years." },
    "Ursa Minor \u2014 the Little Bear":{ t:"Ursa Minor \u2014 the Little Bear", b:"The Little Bear, the Little Dipper: seven stars curling around the pole itself, with Polaris at the tail's tip. It is the still point of the northern sky; everything else on this plate wheels around it.\n\nAncient note: The Phoenicians steered by this constellation, which the Greeks called Cynosura, the Dog's Tail, and thought the finer guide; the Greeks steered by the Great Bear, the Phoenicians by the Little, and Thales is said to have brought the practice to Greece around 600 BC. The word cynosure, a guiding principle, descends from it. Polaris itself is Dhruva in the Vishnu Purana: the immovable, the fixed.\n\nCutting edge: The pole was not always Polaris's. From about 1700 BC to 300 AD the twin stars Kochab and Pherkad, the bowl's front pair in this figure, stood nearest the pole together, and sailors called such pairs the Guardians of the Pole." },
    "Cepheus \u2014 the King":{ t:"Cepheus \u2014 the King", b:"Cepheus, king of Ethiopia, husband of Cassiopeia, a house-shaped figure standing beside his queen near the pole. Modest to the eye, this constellation quietly holds the most important kind of star in modern astronomy.\n\nAncient note: His stars carry Arabic names of a working sky: Errai is the shepherd, Alderamin the right arm, Alfirk the flock. A king drawn among shepherd's tools.\n\nCutting edge: Delta Cephei, in this figure, is the prototype of the Cepheid variables, stars that swell and shrink in a rhythm tied exactly to their true brightness. Henrietta Leavitt's law of that rhythm, read from Cepheids, became the measuring rod that sized the Milky Way and revealed other galaxies. Every distance ladder in cosmology still starts on this star's rung." },
    "Draco \u2014 the Dragon":{ t:"Draco \u2014 the Dragon", b:"Draco, the dragon, the longest coil in the northern sky, winding between the two bears around the pole, its four-star head a small lopsided diamond near Vega.\n\nAncient note: This is Ladon, the hundred-headed dragon who guarded the golden apples of the Hesperides and never slept, until Heracles came for them on his eleventh labour. Hera set the dragon in the sky in grief and gratitude, coiled around the pole, on guard forever.\n\nCutting edge: Draco's faint star Thuban, in the coil, was the pole star of the ancient world: about 4,700 years ago Earth's axis pointed at it, and the pyramid builders of Egypt steered by it. In 2019 NASA's TESS telescope found that Thuban is an eclipsing pair, two stars crossing every 51.4 days, hiding in plain sight for five thousand years of watching." },
    "Dubhe":{ t:"Dubhe", b:"Dubhe, the front top star of the bowl and one of the two Pointers. Magnitude 1.79, an orange giant (K0 III) about 123 light-years away. Its Arabic name means the bear's back. In India it is the sage Kratu. Dubhe is one of the Dipper's two strangers: unlike the five middle stars, it was not born with the group and is only passing through the pattern." },
    "Merak":{ t:"Merak", b:"Merak, the other Pointer, the bowl's front lower star. Magnitude 2.37, a white main-sequence star (A1 V) about 79 light-years away, one of the five Dipper stars born together in the same cloud. Its Arabic name means the loins of the bear; in India it is the sage Pulaha. The line from Merak through Dubhe, extended fivefold, finds Polaris." },
    "Phecda":{ t:"Phecda", b:"Phecda, the bowl's rear lower star, where bowl meets handle. Magnitude 2.44, a white star (A0 V) about 84 light-years away, and a member of the Dipper's traveling family of five. Arabic: the thigh of the bear. In India, the sage Pulastya." },
    "Megrez":{ t:"Megrez", b:"Megrez, the faintest of the seven, the bowl's rear top star at the handle's root. Magnitude 3.31, a white star (A3 V) about 81 light-years away. Its Arabic name means the root of the tail, which is exactly where it sits. In India, the sage Atri." },
    "Alioth":{ t:"Alioth", b:"Alioth, first star of the handle. Magnitude 1.77, the brightest of the seven, a white star (A1 Vp) about 83 light-years away, gently peculiar in its chemistry. In India it is the sage Angiras. Alioth is a suspected slow variable of the Alpha2 Canum Venaticorum kind, its brightness breathing almost imperceptibly as it turns." },
    "Mizar":{ t:"Mizar and Alcor", b:"Mizar, the handle's middle star, magnitude 2.27, about 83 light-years away, with its famous companion Alcor, magnitude 4.01, riding just beside it: the Horse and Rider, the sky's oldest eyesight test. In India they are the sage Vasishtha and his wife Arundhati, still shown to newlyweds as an emblem of closeness. Count the stars here carefully: Mizar is four suns in two close pairs, and in 2009 astronomers found Alcor has a hidden red dwarf of its own. Six stars burn where the eye sees two." },
    "Alkaid":{ t:"Alkaid", b:"Alkaid, the handle's end. Magnitude 1.86, a hot blue-white star (B3 V) about 104 light-years away, the Dipper's second stranger, moving against the family current. Its Arabic name, al-qaid, means the leader. In India it is Marichi, first of the seven sages in the old ordering. In December evenings Alkaid is the last of the seven to rise, near midnight: the leader arrives late." },
    "Caph":{ t:"Caph", b:"Caph, the W's western end, the first of the five to greet the evening. Magnitude 2.27, a yellow-white giant (F2 III) about 55 light-years away, one of the nearest bright stars on this plate. Its Arabic name means the hand, the henna-stained hand of the seated woman." },
    "Schedar":{ t:"Schedar", b:"Schedar, the W's brightest dip. Magnitude 2.24, an orange giant (K0 III) about 228 light-years away. Its Arabic name means the breast of the queen. Schedar is a slow, slight variable, brightening and dimming by a few hundredths over years, a giant's long breathing." },
    "Gamma@Cassiopeia":{ t:"Gamma Cassiopeiae", b:"Gamma Cassiopeiae, the W's center star, has no traditional proper name of its own, a rarity for so bright a star; its modern Chinese name, Tiansi, was adopted by the International Astronomical Union. Magnitude about 2.4 but restless: a hot blue star (B0.5 IVe) some 550 to 600 light-years away, spinning so fast it throws off rings of gas. In the 1930s it flared to magnitude 1.6, and it remains the prototype of a whole class of eruptive stars named for it." },
    "Ruchbah":{ t:"Ruchbah", b:"Ruchbah, the W's fourth star. Magnitude 2.68, a white subgiant (A5 IV) about 99 light-years away. Its name is Arabic rukbah, the knee of the seated woman. Ruchbah keeps a small mystery: it was long reported to be an eclipsing binary with a 759-day period and dips of 0.07 magnitude, but careful modern measurements find no variation larger than 0.01 magnitude. Infrared light reveals a debris disk around it, a ring of dust some 88 AU out, the makings or leavings of planets." },
    "Segin":{ t:"Segin", b:"Segin, the W's eastern end, the faintest of the five. Magnitude 3.38, a blue giant (B3 III) roughly 440 light-years away, the far point of the queen's W." },
    "Deneb":{ t:"Deneb", b:"Deneb, the Swan's tail and the Summer Triangle's northern corner. Magnitude 1.25, a white supergiant (A2 Ia). It lies somewhere between about 1,400 and 2,600 light-years away; even at the near end of that range it is one of the most luminous stars visible to the naked eye, tens of thousands of suns. Deneb is Arabic for the tail, the tail of the hen. Around the year 9800 it will stand nearest the north pole of any bright star, a distant and approximate pole star, seven degrees off." },
    "Sadr":{ t:"Sadr", b:"Sadr, the Swan's heart, where the wings cross the body. Magnitude 2.20, a yellow-white supergiant (F8 Ib) roughly 1,800 light-years away, the distance uncertain. Its name is Arabic for the chest or breast. Sadr sits in a bright, tangled field of Milky Way nebulosity, the heart of the swan glowing inside a cloud." },
    "Albireo":{ t:"Albireo", b:"Albireo, the Swan's beak, and the most beloved double star in the sky: through any small telescope it splits into gold and sapphire, a topaz giant (K3 II) and a blue companion (B8 V), combined magnitude 3.1. The twist, from Gaia's measurements: the two are probably not a bound pair at all, but a chance alignment of two unrelated stars at different distances, a marriage of line of sight. They remain, bound or not, the sky's favorite pair to show a beginner." },
    "Epsilon@Cygnus":{ t:"Gienah Cygni", b:"Gienah, the tip of the Swan's long wing, the wing that reaches toward Lyra. Magnitude 2.48, an orange giant (K0 III) only about 73 light-years away, one of the plate's near neighbors. Gienah is Arabic for the wing. The wing it tips is the long one: from Sadr, this side reaches nearly twice as far as the other wing." },
    "Delta@Cygnus":{ t:"Delta Cygni \u2014 Fawaris", b:"Delta Cygni, the tip of the Swan's short wing, a triple star: a blue-white giant (B9.5 IV) with a close yellow companion and a distant orange third, combined magnitude 2.86, about 165 to 170 light-years away. Its proper name, Fawaris, comes from the Arabic al-Fawaris, the Riders. This modest star has an appointment: around the year 11,250, precession will bring the north pole within three degrees of it, and for at least four centuries Delta Cygni will be Earth's pole star, closer to true north than Deneb ever gets." },
    "Vega":{ t:"Vega", b:"Vega, the fifth brightest star in Earth's sky, magnitude 0.03, a blue-white star (A0 Va) only 25 light-years away, and for thousands of years astronomy's standard candle: magnitude zero itself was once defined by Vega. It spins so fast, once in about 12 hours, that its equator bulges outward. In Chinese legend Vega is the Weaver Girl, parted from the Cowherd across the Milky Way. Around the year 14,500, precession will make Vega the pole star again, as it was some 12,000 years ago.\n\nCutting edge: In 2024, Hubble and Webb together imaged the disk of dust and rubble around Vega, a face-on disk some 100 billion miles wide, and found it ridiculously smooth, with no sign of the large planets astronomers expected to be sculpting it. The smoothness itself is the mystery." },
    "Zeta@Lyra":{ t:"Zeta Lyrae", b:"Zeta Lyrae, the parallelogram's upper corner nearest Vega. To the naked eye one star of magnitude about 4.3; in binoculars it is a wide, easy double, two companions that are in fact a true pair, about 156 light-years away, the quiet corner of the lyre." },
    "Sheliak":{ t:"Sheliak", b:"Sheliak, the lyre's lower western corner. Magnitude about 3.5, but never steady: Sheliak is the prototype of the Beta Lyrae eclipsing binaries, two stars so close they have pulled each other into egg shapes, pouring gas from one to the other, eclipsing every 12.9 days. Through binoculars across a fortnight you can watch it fade and recover. Its name comes through Arabic from the tortoise whose shell, in the old telling, became the first lyre." },
    "Sulafat":{ t:"Sulafat", b:"Sulafat, the lyre's lower eastern corner, the parallelogram's far anchor. Magnitude 3.25, a blue giant (B9 III) roughly 620 light-years away, the most distant star in Lyra's figure. Its name shares the tortoise root with Sheliak: al-sulhafa, the tortoise. Between Sulafat and Sheliak, though neither card can show it, floats the Ring Nebula." },
    "Delta@Lyra":{ t:"Delta Lyrae", b:"Delta Lyrae is two stars sharing a name: Delta1, a blue-white star of magnitude 5.56, and Delta2, a red giant of magnitude 4.30, the one this plate draws. Delta2 is a cool red giant (M4 II) that swells and subsides irregularly, a semiregular variable, the lyre's one ember among blue sparks. The pair marks the edge of a sparse open cluster, the Delta Lyrae cluster, a loose family of young stars drifting together." },
    "Polaris":{ t:"Polaris", b:"Polaris, the North Star, the still point of this whole plate. Magnitude about 1.98, a yellow-white supergiant (F7 Ib) about 447 light-years away, and itself a Cepheid variable, swelling and shrinking every four days, though too gently for the eye to catch. It stands about two-thirds of a degree from the true pole; the sky's whole wheel turns around a point just beside it. The Phoenicians steered by its constellation, Anglo-Saxon sailors called it scip-steorra, the ship-star, and in the Vishnu Purana it is Dhruva, the Immovable, the one fixed thing in a turning world.\n\nCutting edge: In 2024 the CHARA Array in California produced the first images of the surface of a Cepheid variable: Polaris itself, its face mottled with great bright and dark spots that shift over time, a sun's weather seen across 447 light-years. The same work weighed it at 5.1 times the Sun's mass and measured its face at 46 times the Sun's width." },
    "Altair":{ t:"Altair", b:"Altair, the Eagle's eye and the Summer Triangle's southern corner, the most distant point on this plate from the pole: 81 degrees away, which is why it sits at the rim. Magnitude 0.76, the twelfth brightest star in Earth's sky, a white star (A7 V) only 16.7 light-years away, one of our near neighbors. Altair is Arabic for the flying one, the flying eagle, answering Vega the falling eagle across the Milky Way. In Chinese legend Altair is the Cowherd, and Vega the Weaver Girl he may meet one night a year.\n\nCutting edge: In 2007 Altair became the first ordinary sun-like star whose surface was directly imaged, by the CHARA Array: the picture showed a star squashed by its own spin, whirling once in about eight hours, its equator more than a fifth wider than its poles and its poles hotter and brighter than its equator, gravity darkening seen face-on." },
    "Kochab":{ t:"Kochab", b:"Kochab, the Little Dipper's front bowl star, and for two thousand years the north's guide: from about 1700 BC to 300 AD Kochab stood closer to the pole than any other bright star, sharing the watch with Pherkad as the twin pole stars of the ancient world. Magnitude 2.08, an orange giant (K4 III) about 131 light-years away, only slightly fainter than Polaris itself. In 2014 astronomers reported a giant planet around it, at least six times Jupiter's mass, circling every 522 days: the ancient world's north star may have a world of its own." },
    "Pherkad":{ t:"Pherkad", b:"Pherkad, Kochab's partner in the bowl's front wall. Magnitude 3.05, a white bright giant (A3 II-III) roughly 487 light-years away, far behind its partner: the two Guardians of the Pole are a line-of-sight pair, not neighbors. Its name is Arabic for the calf. With Kochab it flanked the pole through the whole age of the pyramids' later kingdoms and the rise of Rome." },
    "Yildun":{ t:"Yildun", b:"Yildun, the first star of the Little Dipper's handle out from the bowl, the nearest figure star to Polaris on this plate. Magnitude 4.36, a white star (A1 V) about 183 light-years away. Its name is Turkish: yildiz, simply, star. A star named Star, standing closest to the still point." },
    "Epsilon@Ursa Minor":{ t:"Epsilon Ursae Minoris", b:"Epsilon Ursae Minoris, the handle's middle joint. Magnitude about 4.2, a yellow giant (G5 III) roughly 300 light-years away, and an eclipsing binary: its companion crosses it in a slow rhythm and the light dips, a working joint in the little figure that holds the pole." },
    "Zeta@Ursa Minor":{ t:"Zeta Ursae Minoris", b:"Zeta Ursae Minoris, the handle's outer joint before the bowl. Magnitude about 4.3, a white star (A3 V) roughly 370 light-years away, one of the seven points of the Little Dipper." },
    "Eta@Ursa Minor":{ t:"Eta Ursae Minoris", b:"Eta Ursae Minoris, the bowl's quiet rear corner. Magnitude about 4.95, the faintest star in the Little Dipper's figure, a yellow-white star (F5 V) only about 97 light-years away, one of the plate's nearer suns wearing the figure's dimmest place." },
    "Errai":{ t:"Errai", b:"Errai, Cepheus's shoulder star, magnitude 3.21, an orange subgiant (K1 III-IV) about 45 light-years away, one of the nearest stars on this plate. Its name is Arabic, ar-ra'i, the shepherd. Errai holds a title in exoplanet history: in 1988 a planet was announced around it, the first ever claimed; doubted, it was withdrawn in 1992, then confirmed in 2002. The planet, Tadmor, at least 1.6 times Jupiter's mass on a 2.475-year orbit, was the first exoplanet found, lost, and found again. And Errai has the pole in its future: around the year 3157 it will pass closer to north than Polaris stands now, and hold the closest approach around 4094." },
    "Delta@Cepheus":{ t:"Delta Cephei", b:"Delta Cephei, the most consequential star on this plate after Polaris. Magnitude swinging between 3.48 and 4.37 every 5.366 days, a supergiant (F5-G1 Ib) about 890 light-years away, measured by the Hubble telescope in 2002 to within 4 percent. Its variability was discovered by John Goodricke in 1784. Delta Cephei is the prototype of the Cepheid variables: stars whose pulse period reveals their true brightness, the relation Henrietta Leavitt found, which let astronomers measure the universe. In 2015, radial-velocity work found it a hidden companion star, a partner unsuspected for two centuries of the closest watching." },
    "Alderamin":{ t:"Alderamin", b:"Alderamin, Cepheus's brightest star, the house's front corner. Magnitude 2.44, a white star (A8 V) about 49 light-years away, another near neighbor, spinning so fast it is noticeably squashed. Its name is Arabic for the right arm. Precession has plans for it: around the year 7500, Alderamin will be the pole star." },
    "Alfirk":{ t:"Alfirk", b:"Alfirk, Cepheus's second star, magnitude 3.23, a blue subgiant (B1 IV) roughly 690 light-years away. Its name is Arabic for the flock. Alfirk is the prototype of the Beta Cephei variables, hot stars that ring like bells with periods of a few hours, their light trembling by hundredths of a magnitude: a whole class of pulsating stars carries this quiet star's name." },
    "Zeta@Cepheus":{ t:"Zeta Cephei", b:"Zeta Cephei, the king's far corner. Magnitude about 3.35, an orange supergiant (K1 IV) roughly 840 light-years away, the most distant star in Cepheus's figure." },
    "Mu@Cepheus":{ t:"Mu Cephei \u2014 the Garnet Star", b:"Mu Cephei, Herschel's Garnet Star, named for its deep red color, the reddest bright star in the northern sky. A red supergiant (M2 Ia) varying irregularly between about magnitude 3.2 and 5.1, one of the largest stars known, hundreds of times the Sun's width; if it sat where the Sun sits, its surface would reach past Jupiter. It lies somewhere around 2,800 to 3,000 light-years away. It is a star near the end of its life, the kind that ends as a supernova, though on no schedule anyone can name." },
    "Thuban":{ t:"Thuban", b:"Thuban, the dragon's coil star, magnitude 3.67, a white giant (A0 III) about 270 light-years away. Five thousand years ago this faint star was the pole star of the world: around 2700 BC Earth's axis pointed at Thuban, and Egyptian builders aligned to it; some passages in the pyramids still aim at where Thuban stood. In 2019, NASA's TESS telescope, watching for planets, caught Thuban doing something no one had seen in five millennia of records: eclipsing. It is two stars, crossing every 51.4 days, each eclipse lasting about six hours." },
    "Eltanin":{ t:"Eltanin", b:"Eltanin, the dragon's eye, the brightest star in Draco despite its Gamma label. Magnitude 2.23, an orange giant (K5 III) about 154 light-years away. Eltanin changed science by accident: in 1725 James Bradley began watching it to measure its parallax, its distance, and instead found its position swaying in a pattern parallax could not explain. By 1729 he had the answer, the aberration of light, the first direct proof that Earth moves around the Sun, and a measure of light's speed against Earth's. The star that refused to give its distance gave the Earth's motion instead. Hipparcos data add a far-future note: in about 1.3 million years Eltanin will swing close by the Sun and may briefly be the brightest star in Earth's sky." },
    "Rastaban":{ t:"Rastaban", b:"Rastaban, the dragon's other eye, magnitude 2.79, a yellow bright giant (G2 II) roughly 380 light-years away. Its name is Arabic, ra's al-thu'ban, the head of the serpent, a name it once shared confusingly with Eltanin in older star lists. Two eyes, two names, one head: the old catalogs tangled them, and the tangle survives in the names." },
    "Kuma":{ t:"Kuma", b:"Kuma, the dragon's jaw, a wide double star: two white stars of magnitude about 4.9 each, an easy split in binoculars, roughly 100 light-years away, the gentlest double on this plate." },
    "Grumium":{ t:"Grumium", b:"Grumium, the dragon's snout, magnitude about 3.75, an orange giant (K2 III) roughly 113 light-years away. Its Latin name means the snout or muzzle in the old glossaries, an oddly humble name for a dragon's nose." },
    "Eta@Draco":{ t:"Eta Draconis", b:"Eta Draconis, a star of the dragon's body where the coil bends. Magnitude about 2.73, a yellow giant (G8 III) roughly 92 light-years away, one of the nearer stars in Draco's figure." },
    "Zeta@Draco":{ t:"Zeta Draconis", b:"Zeta Draconis, the coil's far bend toward the bears. Magnitude about 3.17, a blue-white star (B6 V) roughly 340 light-years away, completing the dragon's coil on this plate." },
    "3I/ATLAS": COMET_3I_CARD
  };
  function skyInfo(key){
    if(!key) return null;
    return SKY_INFO[key] || SKY_INFO[String(key).split('@')[0]] || null;
  }
  /* Where attendance anchors for a sky key: the clicked point if
     one was passed, else the group's centre (or lone point), else
     the named star's own hit circle, with the group that contains
     it. Falls back to open sky rather than failing. */
  function skyAnchor(key, ax, ay, groupKey){
    if(ax!=null&&ay!=null) return { x:ax, y:ay, groupKey:groupKey||key };
    var i, g;
    for(i=0;i<skyGroups.length;i++){ g=skyGroups[i];
      if(g.key===key){
        if(g.lone) return { x:g.lone.fx/100*env.W(), y:g.lone.fy/100*env.H(), groupKey:g.key };
        return { x:(g.fx1+g.fx2)/2/100*env.W(), y:(g.fy1+g.fy2)/2/100*env.H(), groupKey:g.key };
      } }
    var base=String(key).split('@')[0];
    for(i=0;i<skyPtsFlat.length;i++){ var hp=skyPtsFlat[i];
      if(hp.key===key||hp.name===base){
        var hx=hp.x, hy=hp.y, gk=key;
        for(var k=0;k<skyGroups.length;k++){ var gg=skyGroups[k];
          if(gg.lone){ if(Math.abs(gg.lone.fx/100*env.W()-hx)<2&&Math.abs(gg.lone.fy/100*env.H()-hy)<2) gk=gg.key; }
          else if(hx>=gg.fx1/100*env.W()-20&&hx<=gg.fx2/100*env.W()+20&&hy>=gg.fy1/100*env.H()-20&&hy<=gg.fy2/100*env.H()+20) gk=gg.key; }
        return { x:hx, y:hy, groupKey:gk };
      } }
    return { x:env.W()/2, y:env.H()/3, groupKey:key };
  }
  function startAttend(key, ax, ay, groupKey){
    var info=skyInfo(key);
    var nowA=env.now();
    attend={ key:key, groupKey:groupKey||key, x:ax, y:ay, name:info?info.t:key,
      th:env.rand()*6.283, dir:1, prec:env.rand()*6.283, ph:env.rand()*6.283,
      revAt:nowA+14000+env.rand()*16000,
      phase:'transit', ackEnd:0 };
    flyDest=null; restPos=null; mode='attend';
  }
  function openSkyCard(key, ax, ay, groupKey){
    var info=skyInfo(key); if(!info) return false;
    env.emit('closeDrawersSoft');
    lastInteract=env.now();
    summonsEngage();
    sugg=null;
    clearVolition();
    goal=null; env.emit('goal', null);
    cardOpen=true;
    env.emit('cardOpen', { title:info.t, body:info.b });
    env.defer(function(){
      var a=skyAnchor(key, ax, ay, groupKey);
      startAttend(key, a.x, a.y, a.groupKey);
    });
    return true;
  }
  function closeCard(){
    /* a box sit in service does not end by this blunt door. The
       card still closes — that is the host's business, and the
       'cardClose' emit still fires — but the departure itself is
       routed through the release door, so the leaving is his:
       retirePerch warns, he pushes off in character, and the
       host reads the departed signal, exactly as if the host had
       spoken to the door itself. */
    if(mode==='rest'&&restOnBox&&restBoxService){
      retirePerch('box');
      cardOpen=false; env.emit('cardClose');
      return;
    }
    if(!cardOpen) return;
    cardOpen=false; env.emit('cardClose');
    if(mode==='rest'||mode==='fly'){ mode='follow'; flyDest=null; }
    else if(mode==='attend'){ mode='follow'; attend=null; }
  }
  var WORLDS={
    earth:{ name:'Earth', g:1.00, rho:1.00, lesson:'Earth &mdash; the reference animal: the flight every other world is measured against.' },
    mars:{ name:'Mars', g:0.38, rho:0.013, lesson:'Mars &mdash; gravity is not the binding constraint. Air is.' },
    moon:{ name:'The Moon', g:0.165, rho:0.0, lesson:'The Moon &mdash; wings are air-tools. No air, no flight.' },
    titan:{ name:'Titan', g:0.14, rho:4.5, lesson:'Titan &mdash; flight is easy where the air is thick and the weight is light.' },
    magic:{ name:'Earth air, Moon gravity', g:0.165, rho:1.00, lesson:'Earth air, Moon gravity &mdash; the magical premise isolated: one variable moved, everything else honest.' }
  };
  var CUSTOM_LESSON='A world of your own making &mdash; the animal answers the numbers, not the name.';
  var gRel=1, rhoRel=1, worldKey='earth', worldName='Earth';
  var noAirStage='No air. The wings have nothing to bite, so flight is impossible here: the butterfly sinks toward the near field and comes to rest among the wildflowers at the base, low and close. This is honest, not a bug. Ease a whisper of air into the density dial and watch the depth gauge &mdash; there is a threshold where flight comes back.';
  var noAirRadial='No air. The wings have nothing to bite, so flight is impossible here: the butterfly recedes out into the field and comes to rest as a faint, distant point among the stars. This is honest, not a bug. Ease a whisper of air into the density dial and watch the depth gauge &mdash; there is a threshold where flight comes back.';
  function fmtN(v){ return v<0.1 ? v.toFixed(3) : (v<1 ? v.toFixed(2) : v.toFixed(2)); }
  var pendingLog=null;
  function setWorld(g,rho,key,name,lesson,logIt){
    lastInteract=env.now(); cancelWander();
    gRel=g; rhoRel=rho; worldKey=key; worldName=name;
    env.emit('world', { g:g, rho:rho, key:key, name:name, lesson:lesson });
    descentMeter=0; if(gliding && rho<0.03){ gliding=false; flapTime=0; }
    if(logIt){ pendingLog={ t:env.now()+5200, label:name }; }
    env.emit('tele');
  }
  var COMET_3I_POS={ x:88.8, y:45.8 };   /* 3I/ATLAS on the plate — see its card block above SKY_INFO; update the two together */
  var CONST=[
    { name:'Ursa Major \u2014 the Great Bear', lx:54, ly:70, stars:[
      {n:'Dubhe',x:57.5,y:59.6},{n:'Merak',x:59,y:62.1},{n:'Phecda',x:55.6,y:65.2},{n:'Megrez',x:53.4,y:63.8},
      {n:'Alioth',x:50.4,y:64.7},{n:'Mizar',x:47.9,y:65.2,shoulder:{dx:0.55,dy:-0.5}},{n:'Alkaid',x:45.3,y:67.9}],
      lines:[[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6]] },
    { name:'Cassiopeia \u2014 the W', lx:50, ly:24, stars:[
      {n:'Caph',x:46.4,y:29.4},{n:'Schedar',x:48.5,y:27.7},{n:'Gamma',x:49.9,y:29.9},{n:'Ruchbah',x:51.9,y:29.7},{n:'Segin',x:53.5,y:31.9}],
      lines:[[0,1],[1,2],[2,3],[3,4]] },
    { name:'Cygnus \u2014 the Swan', lx:24, ly:44, stars:[
      {n:'Deneb',x:27.8,y:35.3},{n:'Sadr',x:24.4,y:36.2},{n:'Albireo',x:16.2,y:41.2},{n:'Epsilon',x:22.5,y:32.1},{n:'Delta',x:25.8,y:41}],
      lines:[[0,1],[1,2],[3,1],[1,4]] },
    { name:'Lyra \u2014 the Lyre', lx:20, ly:52, stars:[
      {n:'Vega',x:22,y:48.7},{n:'Zeta',x:21.2,y:47.7},{n:'Sheliak',x:18.9,y:47.2},{n:'Sulafat',x:18.5,y:46},{n:'Delta',x:20.8,y:46.5}],
      lines:[[0,1],[1,2],[2,3],[3,4],[4,1]] },
    { name:'Ursa Minor \u2014 the Little Bear', lx:44, ly:44, stars:[
      {n:'Polaris',x:50.2,y:45.6},{n:'Yildun',x:48.3,y:46.7},{n:'Epsilon',x:46.3,y:48.4},{n:'Zeta',x:45.6,y:51},
      {n:'Eta',x:44,y:51.1},{n:'Kochab',x:45.9,y:53.7},{n:'Pherkad',x:44.2,y:54.1}],
      lines:[[0,1],[1,2],[2,3],[3,5],[5,6],[6,4],[4,3]] },
    { name:'Cepheus \u2014 the King', lx:33, ly:30, stars:[
      {n:'Alderamin',x:37.6,y:37.4},{n:'Alfirk',x:41.5,y:39.5},{n:'Errai',x:47.7,y:39.6},{n:'Delta',x:39.5,y:32.2},
      {n:'Zeta',x:38.3,y:33},{n:'Mu',x:36.7,y:35.2}],
      lines:[[0,1],[1,2],[2,3],[3,4],[4,0],[0,5]] },
    { name:'Draco \u2014 the Dragon', lx:33, ly:61, stars:[
      {n:'Thuban',x:46,y:59.5},{n:'Zeta',x:38.2,y:52.2},{n:'Eta',x:37.8,y:55.8},{n:'Grumium',x:32.7,y:51.6},
      {n:'Kuma',x:32.2,y:53},{n:'Rastaban',x:30.8,y:53.8},{n:'Eltanin',x:29.6,y:51.7}],
      lines:[[3,2],[2,1],[1,0],[6,3],[3,4],[4,5],[5,6]] }
  ];
  var LONE=[ {n:'Altair',x:6.5,y:35.9} ];

  var goal=null;
  var skyGroups=[], hoverKey=null;
  function shortName(n){ var i=n.indexOf(' \u2014 '); return i<0?n:n.slice(0,i); }
  /* the flat registry of every clickable point in the sky, in px:
     figure stars, lone stars, Alcor's courtesy dot, and the comet.
     Star hit discs all route through it, so overlapping discs are
     settled by geometry — the nearest centre wins — never by
     paint order (report §7). */
  var skyPtsFlat=[];
  function starDiscR(){ return Math.max(24, Math.min(32, env.W()*0.03)); }
  function nearestSkyPoint(x, y){
    var R=starDiscR(), best=null, bd=R;
    for(var i=0;i<skyPtsFlat.length;i++){ var p=skyPtsFlat[i];
      var d=Math.sqrt((p.x-x)*(p.x-x)+(p.y-y)*(p.y-y));
      if(d<bd){ bd=d; best=p; } }
    return best;
  }
  function hullOf(pts){
    var P=pts.slice().sort(function(a,b){ return a.x-b.x||a.y-b.y; });
    if(P.length<3) return P;
    function cross(o,a,b){ return (a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x); }
    var lo=[], hi=[], i;
    for(i=0;i<P.length;i++){ while(lo.length>=2&&cross(lo[lo.length-2],lo[lo.length-1],P[i])<=0) lo.pop(); lo.push(P[i]); }
    for(i=P.length-1;i>=0;i--){ while(hi.length>=2&&cross(hi[hi.length-2],hi[hi.length-1],P[i])<=0) hi.pop(); hi.push(P[i]); }
    lo.pop(); hi.pop(); return lo.concat(hi);
  }
  function inHull(x, y, hull){
    var inside=false, i, j;
    for(i=0, j=hull.length-1; i<hull.length; j=i++){
      var xi=hull[i].x, yi=hull[i].y, xj=hull[j].x, yj=hull[j].y;
      if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside;
    }
    return inside;
  }
  function hullAreaPct(hull){
    var a=0, i, j;
    for(i=0, j=hull.length-1; i<hull.length; j=i++) a+=(hull[j].x+hull[i].x)*(hull[j].y-hull[i].y);
    return Math.abs(a/2);
  }
  function segDistPx(px, py, ax, ay, bx, by){
    var dx=bx-ax, dy=by-ay, L=dx*dx+dy*dy;
    var t=L?((px-ax)*dx+(py-ay)*dy)/L:0;
    t=Math.max(0, Math.min(1, t));
    var ex=ax+t*dx-px, ey=ay+t*dy-py;
    return Math.sqrt(ex*ex+ey*ey);
  }
  function resolveFigureHit(x, y){
    var xp=x/env.W()*100, yp=y/env.H()*100, i, j;
    var lineHit=null, lineD=7, labelHit=null, hullHit=null, hullArea=1e12;
    for(i=0;i<skyGroups.length;i++){
      var g=skyGroups[i];
      if(g.lone||!g.cn) continue;
      var cn=g.cn;
      for(j=0;j<cn.lines.length;j++){
        var a=cn.stars[cn.lines[j][0]], b=cn.stars[cn.lines[j][1]];
        var d=segDistPx(x, y, a.x/100*env.W(), a.y/100*env.H(), b.x/100*env.W(), b.y/100*env.H());
        if(d<lineD){ lineD=d; lineHit=g; }
      }
      var lx0=cn.lx/100*env.W(), ly0=cn.ly/100*env.H(), lw=cn.name.length*6.4;
      if(x>=lx0-2&&x<=lx0+lw+2&&y>=ly0-12&&y<=ly0+4) labelHit=g;
      if(g.hull&&g.hull.length>=3&&inHull(xp, yp, g.hull)){
        var ar=hullAreaPct(g.hull);
        if(ar<hullArea){ hullArea=ar; hullHit=g; }
      }
    }
    var hit=lineHit||labelHit||hullHit;
    if(!hit) return null;
    return { key:hit.key, cx:(hit.fx1+hit.fx2)/2/100*env.W(), cy:(hit.fy1+hit.fy2)/2/100*env.H() };
  }
  buildSkyData();
  function currentHoldKey(){
    if(mode!=='hold'||!goal) return null;
    for(var i=0;i<skyGroups.length;i++){ var gr=skyGroups[i];
      if(gr.lone){
        var lx=gr.lone.fx/100*env.W(), ly=gr.lone.fy/100*env.H();
        if(Math.sqrt((goal.x-lx)*(goal.x-lx)+(goal.y-ly)*(goal.y-ly))<48) return gr.key;
      } else if(goal.x>=(gr.fx1/100*env.W())-14 && goal.x<=(gr.fx2/100*env.W())+14 && goal.y>=(gr.fy1/100*env.H())-14 && goal.y<=(gr.fy2/100*env.H())+14) return gr.key;
    }
    return null;
  }
  function setGoal(x,y,name){
    attend=null;
    lastInteract=env.now();
    closeCard();
    goal={ x:x, y:y, name:name };
    mode='goal';
    env.emit('goal', goal);
  }
  function clearGoal(){
    goal=null;
    if(mode==='goal'||mode==='hold') mode='follow';
    env.emit('goal', null);
  }
  function skyTap(x, y){
    /* a click that touches a figure's lines, label or hull is a
       summons to the figure, not a pointing at empty sky — the
       stars' own discs intercept their clicks before this handler
       ever runs, so what reaches here and touches a figure
       belongs to the figure (report §7) */
    var fig=resolveFigureHit(x, y);
    if(fig){ openSkyCard(fig.key, fig.cx, fig.cy, fig.key); return; }
    env.emit('closeDrawersSoft');
    /* this click is a recommendation: it settles the deferred
       press in the recommendation's favour — its own time, if
       this is its own time, is not ended by a pointing, and no
       commitment of the animal's is interrupted by one */
    pendingRevoke=false;
    /* the card still closes on a sky click, but only when closing
       it interrupts nothing: not mid-sequence, and not under an
       animal flying to the box or resting on it */
    if(cardOpen&&mode!=='attend'&&!(mode==='rest'&&restOnBox)&&!(mode==='fly'&&flyDest&&flyDest.box)) closeCard();
    plantSuggestion(x, y);
  }

  /* ============ perches: destinations with a surface ============
     Alighting needs a face to land on. True to the vantage
     (awareness nestled in wildflowers, looking up), the perches here rise into the frame
     at its edges: flower heads and grass tips at the periphery, the
     craggy rim at the corners, all silhouetted dark against the sky.
     The sky card's edge is the same kind of surface, summoned to the middle of the frame when a constellation or a star is clicked. */
  var PERCHES=[
    { n:'the dark flower, left', x:12, y:87.5, kind:'flower', s:1, t:0 },
    { n:'the dark flower, right', x:86, y:85.5, kind:'flower', s:1, t:0 },
    { n:'a flower, mid-left', x:30.5, y:89, kind:'flower', s:0.78, t:-6 },
    { n:'a flower, mid-right', x:64, y:86.5, kind:'flower', s:1.18, t:5 },
    { n:'a tall flower, left', x:4.6, y:66, kind:'flower', s:1.28, t:6 },
    { n:'a tall flower, right', x:94.8, y:68, kind:'flower', s:0.95, t:-7 },
    { n:'a grass tip, left', x:23, y:90.5, kind:'grass' },
    { n:'a grass tip, right', x:75, y:91.5, kind:'grass' },
    { n:'the craggy rim, left', x:3.2, y:15, kind:'rim' },
    { n:'the craggy rim, right', x:96.8, y:13, kind:'rim' }
  ];
  var flyDest=null, flyDestName='the box', restPos=null, restName='the box';
  var flowersOn=true;   /* the laboratory charter: flowers are a world parameter, toggleable absent */
  var ringFlowers=[];
  function setGrav(m){ env.emit('grav', m);
    if(m===gravMode) return;
    lastInteract=env.now(); cancelWander();
    gravMode=m;
    if(m==='radial'){ grounded=false; altA=0.95; va=0; }
    else { altA=0.95; va=0; if(!canFly()){ grounded=true; by=floorY(); vy=0; } }
  }
  function setFlowers(b){
    flowersOn=!!b;
    lastInteract=env.now(); cancelWander();
    if(!flowersOn&&mode==='rest'&&restPerch&&(restPerch.kind==='flower'||restPerch.kind==='grass')){ mode='follow'; restPerch=null; }
    if(!flowersOn&&mode==='fly'&&flyDest&&flyDest.perchObj&&(flyDest.perchObj.kind==='flower'||flyDest.perchObj.kind==='grass')){ mode='follow'; flyDest=null; if(wanderActive){ wanderActive=false; wanderLeg=0; wanderHome=null; } }
    layoutPerches(); buildRingData();
    env.emit('layout');
  }
  /* ============ the fourth wall: menus as surfaces ============
     Greg's idea (Dec 5): a menu that is out is a SURFACE in the
     room, not an occlusion. The butterfly is never behind one —
     the lift in liftTick sees to the rendering — and, while the
     fourth-wall switch in the dials panel is on (it governs
     awareness only, never the never-behind rule), the animal may
     notice the menus: it comes onto a menu the light dwells on,
     and a pinned menu's top edge is a perch like a flower or the
     box, with the same flare-and-grab, settle and tenacity. A
     menu it is sitting on is held out by its presence alone, pin
     or no pin, for exactly as long as it sits there; and no
     departure from a menu perch is ever a startle — the leaving
     is always its idea (see closeDrawer and the sheet). */
  function menuPerchName(name){ return name==='tele'?'the telemetry panel\u2019s edge':(name==='env'?'the dials panel\u2019s edge':'the worlds panel\u2019s edge'); }
  function menuPerchObj(name){
    var ds=env.drawer(name); if(!ds||!ds.rect) return null;
    var r=ds.rect;
    /* the perch point rides the top edge at the box's own 68%
       fraction, held clear of the pin and close buttons that live
       at the panel's top-right (and of the switcher's end buttons) */
    var pxX=r.left+Math.min(0.68*r.width, Math.max(48, r.width-110));
    return { n:menuPerchName(name), x:pxX/env.W()*100, y:(r.top-4)/env.H()*100, kind:'menu', menu:name };
  }
  function menuPerchLive(name){ var ds=env.drawer(name); return !!(ds&&ds.open&&ds.pinned); }
  function samePerch(a,b){
    if(!a||!b) return a===b;
    if(a.kind==='menu'||b.kind==='menu') return a.kind===b.kind&&a.menu===b.menu;
    return a===b;
  }
  function pointInOpenDrawer(x,y){
    var drs=env.drawers();
    for(var k in drs){ var d=drs[k]; if(d.open&&d.rect&&inRect(d.rect,x,y)) return true; }
    return false;
  }
  /* the destinations volition may choose from: the sky's perches
     (minus the flowers when the world has none, and minus any a
     surface is standing on just now — that part of the sky is
     covered), plus, while awareness is on, the top edge of every
     pinned-open menu */
  function perchOptions(exclude){
    var opts=[];
    for(var i=0;i<PERCHES.length;i++){ var p=PERCHES[i];
      if(samePerch(p,exclude)) continue;
      if(p._off) continue;
      if(env.perchKinds&&env.perchKinds.indexOf(p.kind)<0) continue;
      if(!flowersOn&&(p.kind==='flower'||p.kind==='grass')) continue;
      if(pointInOpenDrawer(p.x/100*env.W(), p.y/100*env.H())) continue;
      opts.push(p);
    }
    if(wallAware){
      var drs2=env.drawers();
      for(var k2 in drs2){ if(drs2[k2].open&&drs2[k2].pinned){ var mp=menuPerchObj(k2); if(mp&&!samePerch(mp,exclude)) opts.push(mp); } }
    }
    if(HOSTP.length){ refreshHost(); for(var hi2=0;hi2<HOSTP.length;hi2++){ var hp3=HOSTP[hi2]; if(hp3._off||!hp3._volition) continue; if(samePerch(hp3,exclude)) continue; opts.push(hp3); } }
    return opts;
  }
  function menuAtPoint(x,y){
    var drs=env.drawers();
    for(var k in drs){ var d=drs[k]; if(d.open&&d.rect&&inRect(d.rect,x,y)) return k; }
    return null;
  }
  /* the polite waiting place: the point just outside a menu's
     nearest edge, at the light's own level — where the animal
     holds station, on the sky side, while the light is inside
     and has not (or may not) invite it in */
  function borderPoint(name){
    var ds2=env.drawer(name); if(!ds2||!ds2.rect) return null;
    var r=ds2.rect, M=30, x, y;
    var dl=px-r.left, dr=r.right-px, dtp=py-r.top, db=r.bottom-py;
    var m=Math.min(dl,dr,dtp,db);
    if(m===dl){ x=r.left-M; y=clamp(py,r.top+10,r.bottom-10); }
    else if(m===dr){ x=r.right+M; y=clamp(py,r.top+10,r.bottom-10); }
    else if(m===dtp){ y=r.top-M; x=clamp(px,r.left+10,r.right-10); }
    else { y=r.bottom+M; x=clamp(px,r.left+10,r.right-10); }
    x=clamp(x,16,Math.max(17,env.W()-16)); y=clamp(y,22,Math.max(23,env.H()-16));
    return { x:x, y:y };
  }
  function animalOnDrawer(name){ return mode==='rest'&&!!restPerch&&restPerch.kind==='menu'&&restPerch.menu===name; }
  /* the investigating presence: the animal on a menu's surface in
     the linger-follow state, there to examine it. While it lasts,
     an unpinned menu's shelving is suspended — its presence, not
     a landing, is what holds the menu out (the certainty doctrine:
     unpinned ground may be crossed and examined, never landed on) */
  function investigating(name){ return investMenu===name; }
  /* an inbound landing counts too: a menu committed to receive
     the animal does not shelve itself out from under the approach */
  function flyingToMenu(name){ return mode==='fly'&&!!flyDest&&!!flyDest.perchObj&&flyDest.perchObj.kind==='menu'&&flyDest.perchObj.menu===name; }
  /* what suspends a drawer's auto-recede: a landed butterfly on
     it (the menu's duty — absolute, pinned or not, however the
     rest arose), a landing inbound to it, or an investigating
     presence on its surface */
  function menuHeld(name){ return animalOnDrawer(name)||flyingToMenu(name)||investigating(name); }
  /* the graceful departure from a menu perch: a plain mode
     change, nothing more. The leg-led departure itself — legs
     extend, the body lifts on them, then the wings engage — is
     the shared sim's general departure structure (see pushT0 at
     the sim's rest-exit), the same for every perch kind; a menu
     perch is not special. The drawer that asked for this waits
     its own 480ms, so the leaving is visibly first. */
  function departMenuPerch(){
    if(mode!=='rest'||!restPerch||restPerch.kind!=='menu') return;
    clearVolition();
    walkX=null; walkEvT0=0; pushFrom=null;
    restPerch=null; restOnBox=false; restSummoned=false;
    mode='follow';
  }
  /* the edge walk: on a pinned menu's edge, a stay may include a
     short walk — a few body-lengths in all, taken in bouts of a
     few steps with tasting pauses between (the pauses are at
     least half of any walk; the deciding happens in them, and
     the tasting is done by the fore and mid feet — the hind
     tarsi do not taste, Fox 1966). The gait is the dossier's, as
     revised by its supplement: see the GAIT tables above. Steps
     are eased one by one and the jerk is left in — Tinbergen
     called the real thing "curiously jerky", and the jerk is a
     documented feature, not a defect. The walk keeps to the
     edge's safe stretch, clear of the controls at the panel's
     top-right, and ends in a stop. */
  /* a bout is drawn whole: its length in step-events, and whether
     it is a turning bout. A real butterfly reorients on a surface
     by stepping around an arc, never by swivelling in place, so a
     turning bout rotates the heading a few degrees per step-event
     — up to about fifty degrees over the bout — in a direction
     drawn at the bout's start; except that when the heading sits
     far from upright the draw leans toward squaring the animal
     up, so it may right itself if it wants to, in its own time,
     by walking. A plain bout leaves the heading alone. The turn
     is applied to the shared heading target, so every body the
     animal wears turns with the same steps. */
  var boutTurn=0;
  function drawBout(){
    boutEvents=2+Math.floor(env.rand()*5); boutLeft=boutEvents;
    boutTurn=0;
    if(env.rand()<0.5){
      var per=(6+env.rand()*5)*Math.PI/180, dir;
      var off=((headSm+Math.PI*3)%(Math.PI*2))-Math.PI;
      if(Math.abs(off)>0.5&&env.rand()<0.75) dir=off>0?-1:1;
      else dir=env.rand()<0.5?-1:1;
      boutTurn=dir*per;
      if(Math.abs(boutTurn)*boutEvents>0.9) boutTurn=dir*0.9/boutEvents;
    }
  }
  function startMenuWalk(){
    if(!restPerch||restPerch.kind!=='menu'||!menuPerchLive(restPerch.menu)) return false;
    var dsr=env.drawer(restPerch.menu); if(!dsr||!dsr.rect) return false;
    var r=dsr.rect;
    var lo=r.left+22, hi=r.left+Math.max(60, r.width-116);
    if(hi-lo<36) return false;
    var BL=bodyLenPx();
    var dir=env.rand()<0.5?-1:1;
    var dist=BL*(1.2+env.rand()*1.4);
    var txw=clamp(bx+dir*dist, lo, hi);
    if(Math.abs(txw-bx)<BL*0.6){ txw=clamp(bx-dir*dist, lo, hi); }
    if(Math.abs(txw-bx)<14) return false;
    walkX=txw; walkEv=0; walkEvT0=0; pushFrom=null; walkPauseUntil=0;
    drawBout();
    walkLast=env.now();
    return true;
  }
  function menuWalkTick(now){
    var dt=Math.min(0.05,(now-walkLast)/1000)||0.016; walkLast=now;
    if(mode!=='rest'||!restPerch||!(restPerch.kind==='menu'||(restPerch.kind==='host'&&restPerch._walk))){ walkX=null; walkEvT0=0; return; }
    if(walkX===null){
      /* no walk: feet ease back under the body, roll settles */
      decayLegs(0.82);
      walkRollNow+=(0-walkRollNow)*Math.min(1,dt*6); walkBobNow=0;
      return;
    }
    if(now<walkPauseUntil){
      /* standing, tasting: feet planted where they are, the body
         settles; nothing about a pause is empty time. Sometimes a
         fore or mid foot makes one small exploratory shift — a
         tasting touch (front/mid tarsi only; the hind feet do
         not taste, Fox 1966) */
      walkRollNow+=(0-walkRollNow)*Math.min(1,dt*6); walkBobNow=0;
      if(tasteAt&&now>=tasteAt&&!tasteLeg){
        tasteLeg=TASTE_LEGS[Math.floor(env.rand()*TASTE_LEGS.length)];
        tasteAmp=(env.rand()<0.5?-1:1)*(1.5+env.rand()*1.2);
        tasteT0=now; tasteAt=0;
      }
      if(tasteLeg){
        var tp=(now-tasteT0)/900;
        if(tp>=1){ tasteOff[tasteLeg]=0; tasteLeg=null; }
        else tasteOff[tasteLeg]=tasteAmp*Math.sin(tp*Math.PI);
      }
      return;
    }
    var gait=walkGait(), L=bodyLenPx()*0.38, dir=Math.sign(walkX-bx)||1;
    if(walkEvT0===0){
      if(boutLeft<=0) drawBout();
      walkEvT0=now; evBx0=bx; pushFrom=null;
      evAdv=Math.min(L/gait.events.length, Math.abs(walkX-bx));
      offFrom={}; for(var k0 in legOff) offFrom[k0]=legOff[k0];
      /* phase jitter: each stepping leg gets its own swing window,
         shifted by up to ±0.1 of a cycle [Manduca's looseness] —
         the pair steps together-ish, never metronome-exact */
      legWin={}; pushStart=0;
      var sw0=gait.events[walkEv%gait.events.length];
      for(var ji=0;ji<sw0.length;ji++){
        var jw=clamp((env.rand()*2-1)*0.1*gait.events.length,-0.25,0.35);
        legWin[sw0[ji]]=jw;
        pushStart=Math.max(pushStart, jw+gait.swingWin);
      }
      pushStart=clamp(pushStart,0.3,0.75);
    }
    var et=(now-walkEvT0)/gait.stepMs, A=L/2;
    var swingSet=gait.events[walkEv%gait.events.length];
    var allSwung=true;
    for(var si=0;si<swingSet.length;si++){
      var sl=swingSet[si], lp=(et-(legWin[sl]||0))/gait.swingWin;
      if(lp<1) allSwung=false;
      lp=clamp(lp,0,1); lp=1-Math.pow(1-lp,2);
      legOff[sl]=offFrom[sl]+(dir*A-offFrom[sl])*lp;
    }
    if(et<pushStart){
      /* the swing: the stepping feet travel forward over the
         surface while the body holds — the visible jerk lives in
         this alternation of foot-travel and body-travel */
      walkBobNow=0;
    } else {
      /* the push: every walking foot planted, the body travels
         over them; the feet's offsets drain by exactly the body's
         advance, so planted feet stay planted in the world */
      if(!pushFrom){ pushFrom={}; for(var k1 in legOff) pushFrom[k1]=legOff[k1]; }
      var q=(et-pushStart)/(1-pushStart); q=q*q*(3-2*q);
      bx=evBx0+dir*evAdv*q;
      /* only the walking legs drain: they are the planted ones.
         The brush pair (on a nymphalid) is tucked and touches
         nothing, so the body's travel must not drag it */
      for(var gi=0;gi<gait.legs.length;gi++){ var gl=gait.legs[gi]; legOff[gl]=pushFrom[gl]-dir*evAdv*q; }
      walkBobNow=-0.6*Math.sin(Math.PI*q);   /* 1–3% of a body length, settling */
      restPos={ x:bx, y:by };
    }
    /* the body rocks gently toward the stance diagonal, ±3°,
       alternating with the pairs [modelling choice, dossier §8.5] */
    var rollT=(walkEv%2===0?3:-3);
    walkRollNow+=(rollT-walkRollNow)*Math.min(1,dt*7);
    if(et>=1){
      walkEv++; boutLeft--; walkEvT0=0; pushFrom=null;
      /* a turning bout steps the heading around with it — one
         step's worth of the turn per completed step-event */
      if(boutTurn){ if(headTgt===null) headTgt=headSm; headTgt+=boutTurn; }
      if(Math.abs(walkX-bx)<0.6){ bx=walkX; walkX=null; restPos={ x:bx, y:by }; }
      else if(boutLeft<=0){
        /* the bout ends: a tasting pause at least as long as the
           bout was — pauses are half or more of any walk — and
           now and then a long, interested one. A tasting touch
           may be scheduled into it (fore/mid feet only) */
        var pauseMs=boutEvents*gait.stepMs*(1+env.rand());
        if(env.rand()<0.12) pauseMs*=2.6;
        walkPauseUntil=now+Math.max(700,pauseMs);
        tasteAt=(env.rand()<0.45)?now+pauseMs*0.35:0;
      }
    }
  }
  /* ============ the north preference (Greg's ruling, Dec 7) ============
     The animal prefers to arrive facing north — toward the
     horizon, which in this world is up-screen: the top of the
     plate is the far cosmos, and north is the horizon's
     direction from anywhere in it. It is a preference in the
     algorithm, not a mechanism: nothing here commands a loop.
     When a flight's destination is a rest and the direct line
     would deliver him facing far from north — more than about a
     right angle — and the trip is more than a short hop, the
     flight is issued with a waypoint beyond the perch, on its
     far side, so the journey bends around and the final leg
     climbs toward the horizon: he engineers a northerly arrival
     because that is the facing he wants to land with. Short hops
     and small deviations fly direct. The preference acts only
     here, upstream, on which arrival he sets out to make; at
     rest nothing changes — the heading he arrives with is the
     heading he keeps (the heading law), and walking remains the
     only reorientation on a perch. A recommendation's amble is
     not a rest destination and is never shaped by this;
     attendance at a point is not a rest either — only a flight
     that ends in a landing is. Where the plate leaves little
     room beyond a perch (a low flower stands close above the
     base), the waypoint dips only as deep as the room allows
     and the final leg is as northerly as that room permits;
     where even a shallow dip cannot make a northerly leg, the
     flight goes direct and the preference is honestly unmet. */
  var NORTH_MIN_TRIP=210;       /* under this, too short a hop to shape */
  var NORTH_TRIGGER=Math.PI/2;  /* a direct arrival further off north than ~90° */
  function northWaypoint(dx,dy){
    var ddx=dx-bx, ddy=dy-by;
    var d=Math.sqrt(ddx*ddx+ddy*ddy);
    if(d<NORTH_MIN_TRIP) return null;
    var direct=Math.atan2(-ddx,-ddy);
    var off=((direct+Math.PI*3)%(Math.PI*2))-Math.PI; if(off<0)off=-off;
    if(off<=NORTH_TRIGGER) return null;
    var drop=Math.max(85,Math.min(280,d*0.36));
    /* the overshoot point sits beyond the perch, on the side
       the animal is coming from: it is where the steering's
       aim starts, before the aim recedes onto the perch as he
       closes (see simStep). Its lateral swing is sized from
       the start's own lateral offset, not from the drop: a
       start on the perch's own meridian needs the overshoot
       deep and nearly straight below, so the return is a
       climb on the meridian — a wide lateral swing there
       delivered him to the perch's latitude far to the side,
       and the final leg ran level instead of climbing */
    var side=(ddx!==0)?-Math.sign(ddx):(vx>0?1:-1);
    var wx=dx+side*clamp(Math.abs(ddx)*0.5,42,185), wy=dy+drop;
    wx=clamp(wx,36,Math.max(37,env.W()-36));
    wy=Math.min(wy,floorY()-34);
    if(dy-wy>=-26) return null;   /* no room beneath the perch to turn in */
    return { x:wx, y:wy };
  }
  function flyToPerch(p,summoned){
    if(retireBlocksFlightTo(p)) return;   /* a retiring perch cannot be landed on while its retirement is armed */
    /* a summons supersedes a recommendation outright, and settles
       the deferred press: the recommendation is discarded on the
       spot, and its own time, if this is its own time, ends */
    if(summoned){ summonsEngage(); sugg=null; }
    if(p&&p.kind==='menu'){
      /* a menu perch is only as real as the menu: if it has been
         shelved or unpinned since the flight was chosen, the
         destination is gone — the flight is called off, honestly,
         rather than landing on a memory */
      if(!menuPerchLive(p.menu)){
        if(mode==='fly'){ mode='follow'; flyDest=null; }
        if(wanderActive){ wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false; }
        return;
      }
      var mpFresh=menuPerchObj(p.menu); if(mpFresh){ p.x=mpFresh.x; p.y=mpFresh.y; }
    }
    attend=null;
    flightSummoned=!!summoned;
    lastInteract=env.now();
    closeCard();
    goal=null; env.emit('goal', null);
    if(p&&p._dyn){ var hp2=hostPoint(p.hostId); if(hp2){ p.x=hp2.x/env.W()*100; p.y=hp2.y/env.H()*100; } }
    flyDest={ x:p.x/100*env.W(), y:p.y/100*env.H(), name:p.n, perchObj:p };
    if(p&&p._dyn) flyDest.hostId=p.hostId;
    flyDest.wp=northWaypoint(flyDest.x,flyDest.y); flyDest.wpDone=false; flyDest.wpF=1; flyDest.wpT0=env.now();
    flyDestName=p.n; restPos=null;
    flyStart=env.now();
    mode='fly';
  }

  /* ============ the animal ============
     Constants are the animal and the medium's physics, fixed across
     worlds. G0: Earth gravity in screen units. L0: stroke force
     coefficient — a beat's force scales with air density and with the
     SQUARE of stroke depth and beat rate (force follows wing speed
     squared), which is what gives depth its wide authority. */
  var G0=300, L0=2400, T0=2600, BASE_FREQ=3.3;
  var KD=0.0017;            /* aerodynamic drag coefficient */
  var KL_G=0.0068;          /* glide lift coefficient: with KD, a glide ratio of about 4 to 1 */
  var AMP=1.0, CLAPM=1.0, GLIDECAP=1.4, RESTFOLD=0;  /* species profile values — set by setSpecies, never by hand per world */
  var MEAN_CURVE=0.311;     /* mean of the stroke force curve across a beat */
  var DEPTH_MIN=0.04, DEPTH_MAX=1.30, KP=0.0016, KI=0.0022;
  /* simulation state */
  var vx=0, vy=0, phase=0, wingPos=0, gliding=false, glideKind='';
  var flapTime=0, glideTime=0, descentMeter=0, pitchRot=0, pitchBlend=0;
  var clapAmt=0, clapProf=0, takeoffUntil=-99999, lastMode='follow';
  var grounded=false, foldAmt=0, bankSm=0;
  var catchT=-1, catchX=0, catchY=0, restSince=0, restPerch=null, holdSince=0, lastDist=0;
  /* the hold's beat — how long a self-issued hold rests before
     its wander resumes — is drawn afresh at every arrival
     (1.6–3.2 s), never a fixed number: one of the decorrelated
     clocks (see the sentinel passage below) */
  var holdBeat=2200;
  var doorstep=false;   /* set in simStep: a rest-bound flight in its last sixty pixels, aim settled on the perch */
  /* the settle: the post-catch transition onto a perch (see the
     catch branch in simStep), and the previous frame's rendered
     bob/bank, captured at the catch so the settle can blend from
     exactly what the eye was seeing */
  var SETTLE_T=0.65, prevBob=0, prevBank=0, catchBob=0, catchBank=0;
  var lastInteract=env.now(), wanderOn=true, wanderActive=false, wanderLeg=0, wanderStart=0, wanderNext=0, wanderHome=null, wanderHomeBox=false, wanderFromPerch=false;
  /* the wander's budget — how long one episode of its own
     business may run before it concludes — is drawn afresh at
     every episode's start (26–42 s), never a flat thirty: a
     fixed budget and a fixed leg-time can resonate, two
     metronomes finding the one phase where they trap him (the
     stranded hold of Dec 7). Drawn clocks cannot phase-lock;
     see the sentinel passage */
  var wanderBudget=30000;
  /* perch tenacity: a perched animal dwells. Each stay is given a
     fresh window of roughly five to ten seconds; when it runs out
     the animal makes a chance-weighted choice — stay (and the
     window renews) or go. restOnBox marks a sit on the open box,
     whose volition is kept local to the box. */
  var DWELL_MIN=5000, DWELL_MAX=10000, dwellEnd=0, restOnBox=false;
  /* the box sit in service (Greg's ruling, Dec 7 ~6:51pm —
     door #4): when a summons has put him on the open box — the
     constellation sequence's endpoint: transit, acknowledgment,
     the flight to the box, the landing — the sit is service, not
     a perch stay. There is no dwell to expire and no volition
     that leaves: he stays, happily offering his support and
     presence, until the box is done. The sit stays alive while
     it lasts — the weathers, the sway, the small adjustments all
     keep running, because simStep's rest branch is untouched;
     what is removed is only the exit. The one exit is the host's
     word through the release door (retirePerch('box'), below),
     and that departure is the shared leg-led rest-exit. A box
     landing his own volition chose — the box-gravity return, an
     unsummoned flight — is not service: restBoxService stays
     false for it and the ordinary dwell above governs it, as at
     any perch. The flag is taken at the landing, restOnBox &&
     restSummoned; the grounded case is carved out where the
     dwell runs (wanderTick), a rest the ground has claimed
     keeping its dwell as a live exit, the same honest limit the
     release door states for itself. */
  var restBoxService=false;
  /* the two weathers of rest (Greg, Dec 5): a rest is not one
     behaviour but a mode the animal settles into as each stay
     begins, drawn alongside the dwell. S — the settled bask: the
     posture held, with one slow partial shift every few seconds.
     T — thermoregulating: a steady, slow, partial open-close
     cycling of the wings around the posture — a breathing, never
     a flap — modelled from Greg's field observation of a resting
     Gulf fritillary (Dec 5) and the basking literature's general
     account. restCycP/restCycA are the episode's drawn cycle
     period (seconds) and amplitude (a fraction of the stroke,
     partial by construction). The choice is the animal's: no
     panel control reads or sets it. A dwell renewal mostly keeps
     the mode (chooseRestMode(true)) — a long rest may drift once
     into the other weather as it re-settles, but nothing here is
     a switcher. */
  var restMode='S', restCycP=5, restCycA=0.4;
  function chooseRestMode(keep){
    if(keep&&env.rand()<0.75) return;
    restMode=env.rand()<0.5?'T':'S';
    restCycP=3.8+env.rand()*2.4;
    restCycA=0.34+env.rand()*0.16;
  }
  /* whose errand a flight is on: a click's (summoned) or the
     animal's own (volition). Recorded when the flight is issued,
     and remembered by the rest it lands in — the autonomy layer
     below reads it to know which perches are the animal's own
     choices and which a summons put it on. */
  var flightSummoned=false, restSummoned=false;
  /* attendance: a constellation or a star is a point, and points
     are attended, not landed on — see startAttend, the circuit in
     simStep, and the phase machine in wanderTick. A summons is
     answered in three movements: directed transit to the point, a
     brief acknowledgment flutter there, and a directed flight to
     the open box. The acknowledgment's length is drawn per click. */
  var attend=null;
  var ACK_MIN=2000, ACK_MAX=5000;
  var attendPVy=0;   /* the circuit point's own vertical speed, set in simStep */
  /* ============ the recommendation: a point at the empty sky ============
     A click on a thing is a summons; a click on the empty sky is
     a recommendation — the visitor pointing: look over here. It
     is registered, not obeyed: the animal finishes the moment it
     is in, then ambles to the point's neighbourhood in its own
     character and loiters there a while, and the suggestion is
     spent. A summons discards it on the spot; a newer point
     replaces it; unanswered, it fades. It never dislodges a
     rest, and it does not end the animal's own time. sugg is
     null, or { x, y, r, plantedAt, phase, considerAt, loiterEnd,
     and the loiter circuit's th/prec/ph/dir/revAt }. */
  var sugg=null;
  var SUGG_TTL=45000;                 /* fallback only: each suggestion now draws its own fade (38–58 s) and its own amble bound (24–40 s) when planted — decorrelated clocks, see the sentinel passage */
  var SUGG_RMIN=120, SUGG_RMAX=180;   /* the neighbourhood, not the point */
  var amblePVy=0;   /* the loiter circuit point's own vertical speed, set in simStep */
  /* a press during its own time defers its handover until the
     click it becomes declares itself (see aim) */
  var pendingRevoke=false, pendingRevokeAt=0;
  /* ============ engagement-idle autonomy: its own time ============
     Greg's proposal (Dec 5): autonomy keyed not on the animal's
     idleness but on the visitor's engagement. lastEngage is reset
     by any engagement — pointer movement or press anywhere on the
     page (the panel's dials included), taps, keys, the wheel. When
     the stillness outlasts the throttle (the panel's dial, 3–20s,
     standing at 7), the animal's time becomes its own: it leaves
     service from the states it is free to leave — following,
     holding station, its own choices — and chooses from the
     repertoire it already has, flown by the volition machinery
     below; no new animal was built for this, only a new trigger
     and a freer hand. A summons finishes first: mid-sequence,
     mid-summoned-flight, and perched-by-a-click are not taken
     over. The first engagement ends its own time at once. */
  var lastEngage=env.now(), throttleMs=7000, ownThing=false, ownSince=0;
  /* the fourth wall's working state: wallAware is the dials
     panel's switch (default on) and governs awareness only;
     lightMenuKey is the open menu the light is currently inside,
     lightMenuSince when it arrived there, and menuGate whether
     the dwell has opened the way onto that menu's surface;
     surfLift is the never-behind lift — whether the animal is
     currently rendered above the menus */
  var wallAware=true, lightMenuKey=null, lightMenuSince=0, menuGate=false, surfLift=false;
  var LINGER_MS=2500;   /* the dwell that invites it onto a menu */
  /* the investigating latch: set when the gate opens onto a menu,
     held while the animal remains on or at that menu's surface in
     plain following, and cleared when it leaves the surface — an
     investigating presence is what holds an unpinned menu out
     (the certainty doctrine), so the hold must outlast the light's
     own departure by exactly the animal's */
  var investMenu=null;
  /* the edge walk (the general perch-walk, currently at home on
     menu edges): walkX is the px destination of the current walk
     or null. The gait state machine lives in menuWalkTick.
     MOVEMENT PARITY (Greg's direction, Dec 5): this state is the
     SIM's shared state, not the 2D renderer's — the gait phase,
     the bout/pause state and the per-leg offsets live here, the
     roll and bob ride the sim's ordinary bob/bank output (which
     the 3D puppet already consumes), and drawLegs is only the
     2D body's way of drawing legOff. A 3D walk reads the same
     state through __lab.walkState() and invents nothing. */
  var walkX=null, walkLast=0, walkPauseUntil=0;
  var walkEv=0, walkEvT0=0, evBx0=0, evAdv=0, boutLeft=0, boutEvents=0, pushFrom=null;
  var legOff={ FL:0, FR:0, RL:0, RR:0, BL:0, BR:0 }, offFrom={}, legWin={}, pushStart=0.45;
  var walkRollNow=0, walkBobNow=0;
  /* the tasting touch: during a walk's pauses, a fore or mid leg
     may make one small exploratory shift of its foot — tasting is
     a front-and-middle sense [measured in a butterfly, Fox 1966:
     fore- and mid-tarsi react, hind tarsi do not], so the hind
     legs are never given one; their steps are pure steps. It is a
     touch, slow and single — not drumming, which this being does
     not do. */
  var tasteLeg=null, tasteAmp=0, tasteT0=0, tasteAt=0;
  var tasteOff={ FL:0, FR:0, RL:0, RR:0, BL:0, BR:0 };
  var TASTE_LEGS=['BL','BR','FL','FR'];
  /* the leg-led departure, general [measured in a butterfly —
     Pieris take-off, Bimbard 2013: the mid and hind legs extend
     and lift the body BEFORE the first wing downstroke]. Every
     leaving of every perch — flower, box, rim, grass, a menu's
     edge, the ground itself — begins in the legs: on a rest-exit
     the sim holds the animal on its perch for PUSH_MS while the
     legs extend and the body rises on them (the push), and only
     then do the wings engage, onto a body already rising. The
     state is the sim's own, so the 2D skins and the 3D puppet —
     which is driven from this same state — depart identically. */
  var pushT0=0, pushUntil=0;
  var PUSH_MS=300;
  /* ============ the ground: a place it touches, not a place
     it keeps (Greg's ruling and amendment, Dec 5) ============
     Under stage gravity the frame has a lower edge, and a flight
     can touch it short of its goal. That touch is an episode,
     not a state: the animal gathers itself for a beat (one to
     two seconds, drawn per episode), then groundTick reads its
     state and chooses — no new dice. If it still holds a live
     errand (a perch flight, an attendance) it departs legs-first
     and completes the landing. If its goal is spent, the touch
     is all the ground gets: it departs legs-first to somewhere
     that IS a place — the nearest genuine perch if it was on
     its own business, the light if it was not. The ground is
     never adopted, never dwelt on: it is semantics arising from
     the stage's parameters, not a meadow with an ontology of
     its own. (Under radial gravity there is no ground at all,
     and nothing here applies.) An episode that begins for want
     of air is the world's, not the animal's: the decision waits
     for air, however long that takes, and the beat is long past
     by then, so the return of flight is not delayed. */
  var groundSince=0, groundBeat=0, groundDecided=false, groundGo=false;
  /* the gait tables, from the walking dossier (Dec 5) as revised
     by its supplement: NO step-level quantity has ever been
     measured in a walking butterfly — these are modelling choices
     on examined analogy, and the sheet says so. Nymphalids
     (monarch, morpho) walk on FOUR legs — mid and hind; the brush
     forelegs (BL/BR) never step — in diagonal pairs centred on
     antiphase, {L-mid + R-hind} then {R-mid + L-hind} [inferred:
     the pan-insect phase pattern minus the forelegs], loosened
     with ±0.1-cycle phase jitter [transferred from Manduca
     sexta, whose measured mid/hind coordination ranges from
     synchrony to alternation — the pairing is a central tendency,
     not a metronome]. The silvery blue walks on SIX in the fly's
     swing order. Tempo: a leg cycles at ~1.25 Hz [inferred from
     the transferred speed ÷ the transferred stride], so a cycle
     is 800ms — two 400ms step-events for the nymphalids, four
     200ms ones for the blue. Duty factor ~0.75 [transferred from
     the cockroach slow-walk continuum]: the swing is brisk, the
     planted push absorbs the time. Stride 0.38 of a body length
     per cycle [transferred from Drosophila's proportion], which
     puts the amble at ~0.48 BL/s — at the floor of the measured
     lepidopteran purposeful range, 0.4–0.7 BL/s [transferred
     from Bombyx mori], as an amble between tastes should be. */
  var GAIT_NYMPH={ stepMs:400, swingWin:0.45, events:[['FL','RR'],['FR','RL']], legs:['FL','FR','RL','RR'] };
  var GAIT_BLUE={ stepMs:200, swingWin:0.80, events:[['BL'],['FR','RL'],['BR'],['FL','RR']], legs:['FL','FR','RL','RR','BL','BR'] };
  function walkGait(){ return speciesKey==='blue'?GAIT_BLUE:GAIT_NYMPH; }
  function bodyLenPx(){ return SPECIES[speciesKey].size*0.403; }
  function decayLegs(f){ for(var k in legOff) legOff[k]*=f; for(var k2 in tasteOff) tasteOff[k2]*=f; if(f===0){ tasteLeg=null; tasteAt=0; } }
  /* the 2.0 body and the second geometry: abdomen undulation and
     legs are renderings keyed to the flight states (forces never
     read them); radial gravity moves the contest to a depth axis —
     altA is altitude (1 = the near plane, 0 = far among the stars),
     va its rate, and falling in radial mode is recession */
  var abdomenOn=true, legsOn=true, abdAng=0, abdEnv=0, legExt=0;
  var gravMode='stage', altA=0.95, va=0, rScale=1;
  var KR=1/300;   /* depth-axis rate: maps the stage force balance onto altitude */
  /* the controller: an integrator that remembers effort (depthInt),
     a proportional answer to the present error, and per-beat latched
     commands — each beat is flown at the depth and rate the error
     signal asked for at that beat's start, so beats differ exactly
     as much as the corrections differ */
  var depthInt=0.70, depthCmd=0.70, beatDepth=0.70, beatFreqRatio=1.0, demand=0;
  function floorY(){ return env.H()-26; }
  function maxMeanLift(){ return L0*rhoRel*DEPTH_MAX*DEPTH_MAX*1.15*1.15*MEAN_CURVE; }
  function canFly(){ return maxMeanLift() > G0*gRel*1.03; }
  function clapProfile(f){
    /* the shape of the clap across one beat (f = cycle fraction, 0 at
       the start of the downstroke): close over the last stretch of the
       upstroke, hold at the top, fling open in about half the closing
       time — as on the flight-philosophies page */
    if(f>=0.80&&f<0.95){ var t=(f-0.80)/0.15; return t*t*(3-2*t); }
    if(f>=0.95||f<0.05) return 1;
    if(f>=0.05&&f<0.13){ var t2=(f-0.05)/0.08; return 1-(t2*t2*(3-2*t2)); }
    return 0;
  }
  function simStep(dt, now){
    var gx, gy;
    if(mode==='attend'&&attend){
      /* A SUMMONS, ANSWERED (Greg's ruling, Dec 5). The click is
         answered in three movements. TRANSIT: a directed flight to
         the point itself — the wandering bias below is suppressed,
         the steering aims at the anchor, and the animal's flutter
         and glide texture is untouched; purposeful, not a drone's
         beeline. ACKNOWLEDGMENT: on arrival (the phase machine in
         wanderTick marks it), a brief flutter at the point, two to
         five seconds drawn per click, flown as the patrol pattern
         at small scale — tight circuits of about thirty pixels, a
         few seconds a circuit, the Lollygagger bias bending the
         heading so it meanders rather than tracing a figure. Then
         the machine sends it to the open box. The wide patrol
         circuits this branch once flew as the click's whole answer
         survive as the animal's unsummoned behaviour; a summons is
         not answered with them. No rest and no grab at a point,
         ever: there is nothing here to land on. */
      attend.th+=attend.dir*(2*Math.PI/3.2)*dt;
      attend.prec+=(2*Math.PI/75)*dt;
      if(now>attend.revAt){ attend.dir*=-1; attend.revAt=now+14000+env.rand()*16000; }
      if(attend.phase==='transit'){
        if(attend.anchorFn){ var ap2=attend.anchorFn(); if(ap2){ attend.x=ap2.x; attend.y=ap2.y; } }
        gx=attend.x; gy=attend.y;
        /* the target is standing still, so the glide's descent
           clock reads the animal's own motion in transit, as in
           any directed flight */
        attendPVy=0;
      } else {
        var aMaj=31+8*Math.sin(now*0.0009+attend.ph);
        var aMin=aMaj*0.58;
        var cth=Math.cos(attend.th), sth=Math.sin(attend.th);
        var cpr=Math.cos(attend.prec), spr=Math.sin(attend.prec);
        gx=clamp(attend.x+cpr*aMaj*cth-spr*aMin*sth, 30, Math.max(31,env.W()-30));
        gy=clamp(attend.y+spr*aMaj*cth+cpr*aMin*sth, 36, Math.max(37,env.H()-30));
        /* the circuit point's own vertical speed: on the descending
           half of the circuit the animal is being led downward, and
           that — not its jittery instantaneous vy — is what the
           glide's descent clock reads in the acknowledgment */
        attendPVy=(-spr*aMaj*sth+cpr*aMin*cth)*attend.dir*(2*Math.PI/3.2);
      }
    }
    else if(mode==='fly'||mode==='rest'){
      var dstX, dstY;
      if(flyDest&&flyDest.hostId){ var hp=hostPoint(flyDest.hostId); if(hp){ dstX=hp.x; dstY=hp.y; } else { dstX=flyDest.x; dstY=flyDest.y; } }
      else if(flyDest&&!flyDest.box){ dstX=flyDest.x; dstY=flyDest.y; }
      else { var c=boxPerch(); dstX=c.x; dstY=c.y; }
      gx=dstX; gy=dstY;
      /* the north preference, as steering: while the approach
         is still far out, the aim is offset from the perch by
         the overshoot vector — the aim sits beyond the perch,
         on its far side, and the flight curves toward it; as
         the animal closes, the offset fades out and the aim
         settles onto the perch itself, so the last stretch is
         a direct run made from below and beside, on a line the
         curve has been bending toward the vertical all the
         way in. (A fixed waypoint was tried first and measured
         wanting: every handover test — a plane through the
         point, an opening distance, an alignment of headings —
         either ended the leg the moment it began or handed
         over with the bend still unmade, and the arrival was
         left to the endgame's milling. The receding aim makes
         one continuous curve of the whole approach instead:
         there is no handover to mistime.) */
      if(mode==='fly'&&flyDest&&flyDest.wp&&!flyDest.wpDone){
        /* the fade is keyed on the distance to the aim itself,
           and never runs backward. Keyed on the distance to
           the perch, it outran the animal: his dive at the
           overshoot passed within the window of the perch
           early, the aim collapsed onto it while he was still
           on the wrong side with his momentum unspent, and the
           arrival was a plain approach from wherever he was.
           Keyed on the aim, the fade is self-paced — the aim
           recedes exactly as fast as he closes on it, and only
           settles onto the perch when he is truly on its
           doorstep, on the curve the overshoot drew */
        /* the loop must actually go around: the aim may not
           settle onto the perch until the animal has passed
           the perch's own latitude — until he is below it,
           on the far side, the aim holds at least the last
           third of its offset, however close he flies. A dive
           down the meridian otherwise collapses the fade
           along its own line and arrives heading south, the
           loop unflown */
        /* a failsafe, plainly: if a shaped flight has run
           fourteen seconds without the shape completing, the
           shape is abandoned and the direct approach finishes
           the journey — a preference must never imprison a
           flight, and a summons must always land */
        if(env.now()-(flyDest.wpT0||0)>14000){ flyDest.wpDone=true; }
        var belowP=(by>dstY+30);
        var fUse=belowP?flyDest.wpF:Math.max(flyDest.wpF,0.35);
        var cAx=dstX+(flyDest.wp.x-dstX)*fUse, cAy=dstY+(flyDest.wp.y-dstY)*fUse;
        var adx5=cAx-bx, ady5=cAy-by;
        var aDist=Math.sqrt(adx5*adx5+ady5*ady5);
        var fN=clamp((aDist-45)/240,0,1);
        if(fN<flyDest.wpF) flyDest.wpF=fN;
        fUse=belowP?flyDest.wpF:Math.max(flyDest.wpF,0.35);
        if(flyDest.wpF<=0&&belowP){ flyDest.wpDone=true; gx=dstX; gy=dstY; }
        else { gx=dstX+(flyDest.wp.x-dstX)*fUse; gy=dstY+(flyDest.wp.y-dstY)*fUse;
          /* the aim itself never rides as low as the overshoot
             point: the animal's vertical play around an aim is
             tens of pixels, and an aim forty-eight pixels above
             the base keeps the chase off the floor — a graze
             there hands him to the ground's own machinery in
             the middle of an approach */
          if(dstY<floorY()-48) gy=Math.min(gy,floorY()-48); }
      }
    }
    else if((mode==='goal'||mode==='hold')&&goal){ gx=goal.x; gy=goal.y; }
    else if(mode==='amble'&&sugg){
      /* THE RECOMMENDATION, TAKEN UP. Going: the target is the
         point, but the steering below keeps the wandering bias —
         the flight is an amble, not an answer; arrival is judged
         on the neighbourhood (see suggTick), never on the point.
         Loitering: the patrol pattern at the neighbourhood's
         scale — a slow circuit of the area, scoping out the view
         the visitor pointed at. */
      if(sugg.phase==='loiter'){
        sugg.th+=sugg.dir*(2*Math.PI/11)*dt;
        sugg.prec+=(2*Math.PI/75)*dt;
        if(now>sugg.revAt){ sugg.dir*=-1; sugg.revAt=now+14000+env.rand()*16000; }
        var lMaj=sugg.r*0.62, lMin=lMaj*0.58;
        var lct=Math.cos(sugg.th), lst=Math.sin(sugg.th);
        var lcp=Math.cos(sugg.prec), lsp=Math.sin(sugg.prec);
        gx=clamp(sugg.x+lcp*lMaj*lct-lsp*lMin*lst, 30, Math.max(31,env.W()-30));
        gy=clamp(sugg.y+lsp*lMaj*lct+lcp*lMin*lst, 36, Math.max(37,env.H()-30));
        amblePVy=(-lsp*lMaj*lst+lcp*lMin*lct)*sugg.dir*(2*Math.PI/11);
      } else {
        /* going, by way of its own point (see suggTick): the
           current leg's end — the via, until the animal is near
           it, then the pointed-at point — is steered at through a
           wandering aim, a slow small circuit around the leg's
           end, for texture. The detour is the route; the wobble
           is only its grain. */
        var tp=(sugg.via&&!sugg.viaDone)?sugg.via:sugg;
        var sdx2=tp.x-bx, sdy2=tp.y-by, sDist=Math.sqrt(sdx2*sdx2+sdy2*sdy2);
        var wobR=Math.min(90, sDist*0.35);
        sugg.th+=sugg.dir*(2*Math.PI/6.5)*dt;
        gx=clamp(tp.x+Math.cos(sugg.th)*wobR, 30, Math.max(31,env.W()-30));
        gy=clamp(tp.y+Math.sin(sugg.th)*wobR*0.8, 36, Math.max(37,env.H()-30));
        amblePVy=0;
      }
    }
    else { gx=tx; gy=ty;
      /* the fourth wall's gate, on plain following only: while
         the light is inside an open menu, the animal waits at
         that menu's nearest sky-side border — unless the light
         has dwelt there long enough, with awareness on, for the
         gate to open (see wallTick), in which case the light
         itself is the target again, on the menu's surface. A
         summons is never gated: flights, attendance and rests
         read their own targets above, untouched by this. */
      if(lightMenuKey&&!menuGate){ var bpw=borderPoint(lightMenuKey); if(bpw){ gx=bpw.x; gy=bpw.y; } }
    }
    var dx=gx-bx, dy=gy-by, dist=Math.sqrt(dx*dx+dy*dy);
    /* the destination's own distance, kept apart from the
       steering distance: while a north-preference waypoint is
       live the two differ, and the rules that belong to the
       destination — the grab, and the glide's ban on a
       landing's last stretch — read this one, never the
       waypoint's */
    var dDest=dist;
    doorstep=(mode==='fly'&&dDest<60&&(!flyDest||!flyDest.wp||flyDest.wpDone));
    if(mode==='fly'&&flyDest&&flyDest.wp&&!flyDest.wpDone){ var ddx4=dstX-bx, ddy4=dstY-by; dDest=Math.sqrt(ddx4*ddx4+ddy4*ddy4); }
    var wpLive=(mode==='fly'&&flyDest&&flyDest.wp&&!flyDest.wpDone);
    if(lastMode==='rest'&&mode!=='rest'){ pushT0=now; pushUntil=now+PUSH_MS; takeoffUntil=pushUntil+1100; walkX=null; walkEvT0=0; pushFrom=null; walkRollNow=0; walkBobNow=0; decayLegs(0); }
    lastMode=mode;
    if(pushUntil&&!grounded&&mode!=='rest'){
      if(now<pushUntil){
        /* the push: still on the perch, legs extending, the body
           rising on them. No wingbeat, no clap, no travel — the
           wings have not been given the body yet. The pose is the
           rest pose with the lift in it, so both renderers (the
           2D skins and the 3D puppet, driven from this state)
           show the same departure. */
        vx=0; vy=0; gliding=false; clapProf=0; catchT=-1;
        wingPos+=(-0.60-wingPos)*Math.min(1,dt*2.2);
        foldAmt+=(RESTFOLD-foldAmt)*Math.min(1,dt*1.8);
        altA+=(0.92-altA)*Math.min(1,dt*2);
        var prP=clamp((now-pushT0)/PUSH_MS,0,1);
        var rbobD=-1.1+0.4*Math.sin((now-t0)/2400);
        return { bob:rbobD-3.4*Math.sin(prP*Math.PI/2), bank:Math.sin((now-t0)/1500)*2.5, pitch:0 };
      }
      /* the push completes: the body leaves already rising, and
         the takeoff clap (takeoffUntil, set at the rest-exit) is
         now the wings' first downstroke onto that rising body */
      pushUntil=0; vy-=42;
    }
    if(mode!=='fly') catchT=-1;
    if(mode==='fly'&&catchT<0&&!wpLive&&dist<18&&Math.sqrt(vx*vx+vy*vy)<260&&!(flyDest&&flyDest.wp&&!flyDest.wpDone)){
      catchT=0; catchX=bx; catchY=by; catchBob=prevBob; catchBank=prevBank;
    }
    if(mode==='fly'&&catchT>=0){
      /* the flare-and-grab, and then the settle. The grab itself is
         quick — on final approach the animal flares, reaches, and
         its legs catch, and the velocity dies as the grab takes it.
         But the animal does not pop into its sitting position. Over
         the next ~0.65s it settles onto the perch: the offset between
         where the legs caught and the perch point eases away on a
         critically damped curve (no overshoot, no bounce), the body
         dips a few pixels as its weight comes onto the legs and
         recovers as they take it, the legs finish extending while the
         body is still arriving — they plant first — the wings
         crossfade into the rest posture and the species fold begins,
         the pitch unwinds, and the flight bob/bank blend into the
         rest sway on the same curve, so that when rest begins
         nothing changes hands. The same catch takes a fall past the
         perch, if the fall is close enough and slow enough;
         otherwise it misses, honestly. */
      catchT+=dt/SETTLE_T;
      var su=Math.min(1,catchT);
      /* critically damped approach (1-(1+5u)e^-5u), normalised so
         it ends exactly on the perch */
      var se=(1-(1+5*su)*Math.exp(-5*su))/0.95957;
      if(su>=1) se=1;
      var dip=3.2*Math.sin(Math.PI*su);
      bx=catchX+(gx-catchX)*se;
      by=catchY+(gy-catchY)*se+dip;
      vx=0; vy=0; gliding=false;
      clapProf*=Math.exp(-4*dt);
      /* the wings crossfade into the rest posture from the catch
         on: toward the plain bask the rest branch holds (its slow
         shift cycle starts from zero as rest begins, so the target
         is continuous across the handoff), and the fold begins now,
         at the catch, not after arrival */
      wingPos+=((-0.60)-wingPos)*Math.min(1,dt*3.2);
      foldAmt+=(RESTFOLD-foldAmt)*Math.min(1,dt*1.8);
      pitchRot*=Math.exp(-dt/0.15);
      altA+=(0.92-altA)*Math.min(1,dt*2);
      var rbobS=-1.1+0.4*Math.sin((now-t0)/2400);
      var rbankS=Math.sin((now-t0)/1500)*2.5;
      var bobS=catchBob+(rbobS-catchBob)*se;
      var bankS=catchBank+(rbankS-catchBank)*se;
      if(su>=1){
        mode='rest'; grounded=false; bx=gx; by=gy; restPos={x:gx,y:gy}; restName=flyDestName;
        /* the rest-exit above samples lastMode before this flip,
           so without this the sample stays 'fly' for a frame —
           and a departure asked for in that first frame-gap
           (a host's warning through the release door, a menu's
           duty) would lose its leg-led push entirely. The stored
           sample is corrected to the frame's true end state.
           (Found by the release door's proof battery, Dec 7.) */
        lastMode='rest';
        restPerch=(flyDest&&flyDest.perchObj)?flyDest.perchObj:null; restSince=now; catchT=-1; pitchRot=0;
        restOnBox=!!(flyDest&&flyDest.box);
        restSummoned=flightSummoned;
        restBoxService=restOnBox&&restSummoned;
        dwellEnd=now+((restPerch&&restPerch._dwellMin!=null)?restPerch._dwellMin:DWELL_MIN)+env.rand()*(((restPerch&&restPerch._dwellMax!=null)?restPerch._dwellMax:DWELL_MAX)-((restPerch&&restPerch._dwellMin!=null)?restPerch._dwellMin:DWELL_MIN));
        chooseRestMode(false);
        if(wanderActive&&(wanderLeg===1||wanderLeg===3)){ wanderActive=false; wanderLeg=0; wanderHomeBox=false; wanderFromPerch=false; wanderNext=now+50000+env.rand()*40000; }
        return { bob:rbobS, bank:rbankS, pitch:0 };
      }
      return { bob:bobS, bank:bankS, pitch:pitchRot };
    }
    if(mode==='goal'&&dist<10&&Math.sqrt(vx*vx+vy*vy)<95){ mode='hold'; holdSince=now; holdBeat=1600+env.rand()*1600; }
    if(mode==='rest'){
      if(restPerch&&restPerch._dyn&&!restPerch._walk){ var rp=hostPoint(restPerch.hostId); if(rp){ bx=rp.x; by=rp.y; restPos={x:rp.x,y:rp.y}; } else { mode='follow'; restPerch=null; restPos=null; } }
      clapProf=0; gliding=false;
      altA+=(0.92-altA)*Math.min(1,dt*2); va=0;
      var rt2=(now-restSince)/1000;
      var walking=(walkX!==null);
      if(restMode==='T'&&!walking){
        /* thermoregulating: a steady, slow breathing of the wings
           around the species' posture, continuous for the whole
           stay. The cycle rides the channel the posture leaves
           open: a basking species cycles wingPos around the open
           bask; a folded species cycles foldAmt instead — partial
           openings from upright, never flat. Partial by
           construction: restCycA is a fraction of the stroke, and
           the fold target never opens past ~0.72. The cycle's
           phase runs from the stay's start, where the catch left
           both channels at the posture, so it begins in step. */
        var cycT=Math.sin(2*Math.PI*rt2/restCycP);
        if(RESTFOLD>0.5){
          wingPos+=((-0.60)-wingPos)*Math.min(1,dt*2.2);
          foldAmt+=((RESTFOLD-restCycA*0.55*(0.5-0.5*cycT))-foldAmt)*Math.min(1,dt*1.8);
        } else {
          wingPos+=((-0.60+restCycA*cycT)-wingPos)*Math.min(1,dt*2.2);
          foldAmt+=(RESTFOLD-foldAmt)*Math.min(1,dt*1.8);
        }
      } else {
        /* the settled bask — and every walk episode, whatever the
           weather: walking is done folded [observed: the
           grayling's walk, Tinbergen], undisturbed by the modes.
           The posture is held, and every few seconds the animal
           makes one slow partial adjustment — opening and closing
           a little — and re-settles, the way a resting butterfly
           shifts on its flower; the species' bask resumes when a
           walk ends */
        var cyc2=rt2%7.5;
        var bump2=cyc2<1.6 ? Math.sin(Math.PI*cyc2/1.6) : 0;
        bump2=bump2*bump2*(3-2*bump2);
        var baskT=-0.60+0.90*bump2;
        wingPos+=(baskT-wingPos)*Math.min(1,dt*2.2);
        var foldT=walking?Math.max(RESTFOLD,0.92):RESTFOLD;
        foldAmt+=(foldT-foldAmt)*Math.min(1,dt*1.8);
      }
      var rbob=-1.1+0.4*Math.sin((now-t0)/2400);
      return { bob:rbob+walkBobNow, bank:Math.sin((now-t0)/1500)*2.5+walkRollNow, pitch:0 };
    }
    /* steering desire: an arrive-shaped desired velocity, softened
       inside a small zone around the target so the pulsed controller
       settles into a gentle orbit instead of chattering */
    var spd=Math.min(540, dist*2.1);
    /* the amble's tempo: a stroll, not a commute — slower than a
       summons' flight, so the wandering steering has time to
       speak on the way */
    if(mode==='amble'&&sugg&&sugg.phase==='going') spd=Math.min(190, dist*1.4);
    var flare=1;
    if(mode==='fly'){ flare=clamp(dist/110,0,1); spd=Math.min(spd, 85+430*flare); }
    /* a shaped flight also travels its last stretch slower
       (the north preference, continued): the grab asks for a
       slow pass through a small disc, and a climb that arrives
       at cruise speed blows through it, overshoots to the
       side, and creeps home at gravity's sag — the arrival
       then reads as the creep, not the climb. Capping the
       speed as the perch nears lets the grab happen on the
       climb itself. Unshaped flights keep their pace. */
    if(mode==='fly'&&flyDest&&flyDest.wp){ var capN=dDest<150?130:(dDest<280?200:Infinity); if(spd>capN) spd=capN; }
    if(dist<16){ spd*=0.30+0.70*(dist/16); }
    var dvx=0, dvy=0;
    if(dist>0.5){ dvx=dx/dist*spd; dvy=dy/dist*spd; }
    if((mode==='attend'&&attend&&attend.phase!=='transit')||(mode==='amble'&&sugg&&sugg.phase==='going')){
      /* the Lollygagger's steering bias, borrowed from the flight
         page: slow composed sines rotating the desired heading, so
         the acknowledgment's flutter meanders instead of tracing
         its ellipse. A transit is never biased: a flight answering
         a click steers for the point itself. The recommendation's
         amble is biased by the same hand — wandering is its
         character, where a summons' transit is directness. */
      var wa2=0.35*(Math.sin(now*0.0007)+Math.sin(now*0.00043+1.7))/2;
      var csA=Math.cos(wa2), snA=Math.sin(wa2);
      var rdx2=dvx*csA-dvy*snA, rdy2=dvx*snA+dvy*csA;
      dvx=rdx2; dvy=rdy2;
    }
    /* the controller: vertical error first. sinkErr > 0 means sinking
       faster than desired — answer with depth. The integrator finds
       the hover; the proportional term answers the moment, and a
       share of the total acceleration demand deepens the stroke
       too, the way the animal deepens to accelerate or take off —
       the integrator still owns the equilibrium, so settled depths
       are unchanged. Anti-
       windup: no integrating further into a saturation. */
    var vaDes=clamp((0.92-altA)*1.4,-0.45,0.45);
    var sinkErr=(gravMode==='radial') ? (vaDes-va)*300 : (vy-dvy);
    var evx=dvx-vx, evy=dvy-vy;
    var accelNeed=clamp(Math.sqrt(evx*evx+evy*evy)/300,0,1);
    var climbNeed=(dvy<0)?clamp(-dvy/300,0,1):0;
    demand=clamp(Math.max(accelNeed, climbNeed),0,1);
    if(gravMode==='radial') demand=clamp(Math.max(demand, Math.abs(vaDes-va)*1.6),0,1);
    /* saturation is judged on this frame's command, computed before
       the integrator moves, with a small deadband around each limit:
       judged on last frame's value, or on the exact limit, a command
       riding the limit lets the integrator leak past it a frame at a
       time (measured on Titan: during a long descent the command
       flickered within a hundredth of the floor for seconds while the
       integrator bled from 0.38 to its own 0.04 floor, and the hover
       then had to be re-wound from empty). No integrating further
       into a saturation — the current frame, with a deadband, is
       what enforces it. */
    var rawCmd=depthInt+KP*sinkErr+0.22*accelNeed;
    depthCmd=clamp(rawCmd,DEPTH_MIN,DEPTH_MAX);
    var satHigh=depthCmd>=DEPTH_MAX-0.02, satLow=depthCmd<=DEPTH_MIN+0.02;
    if(!((satHigh&&sinkErr>0)||(satLow&&sinkErr<0))){ depthInt=clamp(depthInt+KI*sinkErr*dt,0.04,1.32); depthCmd=clamp(depthInt+KP*sinkErr+0.22*accelNeed,DEPTH_MIN,DEPTH_MAX); }
    var freqRatioT=0.88+0.27*demand;
    /* among the wildflowers: the controller still runs (the telemetry stays
       honest — watch the depth pin), but no force can lift it until
       the world allows flight and the light calls it upward */
    var farRest=(gravMode==='radial'&&altA<=0.001&&!canFly());
    if(grounded||farRest){
      if(grounded){ by=floorY(); vy=0; vx*=Math.exp(-3*dt); }
      /* leaving the ground (the episode machine is groundTick's):
         while an episode is still in its beat, nothing leaves —
         a touch is gathered through, not bounced off. Once it is
         decided, three doors stand open: the old one (the target
         high above), the decision's own word (groundGo), and any
         purposeful flight under way, which may leave for a target
         at any height — a grass tip is a place, and it is not far
         above the floor. Every leaving runs the ground push below:
         legs extend, the body rises on them, then the wings. */
      var epOpen=groundSince>0&&!groundDecided;
      var gLeave=grounded&&canFly()&&!epOpen&&(gy<by-50||groundGo||(groundDecided&&(mode==='fly'||mode==='goal'||mode==='attend')));
      if(gLeave&&!pushUntil){ pushT0=now; pushUntil=now+PUSH_MS; }
      if(gLeave&&pushUntil&&now>=pushUntil){ grounded=false; groundSince=0; groundDecided=false; groundGo=false; takeoffUntil=now+1100; pushUntil=0; vy-=42; }
      else{
        flapTime+=dt;
        if(pushUntil&&now<pushUntil){
          /* the ground departure is leg-led too: the legs extend
             and the body rises on them, wings still folded, before
             the first downstroke is allowed */
          clapProf=0;
          wingPos+=((0.95)-wingPos)*Math.min(1,dt*3);
          pitchRot*=Math.exp(-3*dt);
          var prG=clamp((now-pushT0)/PUSH_MS,0,1);
          return { bob:-3.4*Math.sin(prG*Math.PI/2), bank:0, pitch:pitchRot };
        }
        var foldTarget=(rhoRel<0.005)?1:0;
        foldAmt+=(foldTarget-foldAmt)*Math.min(1,dt*1.6);
        if(foldAmt<0.5){
          phase+=2*Math.PI*BASE_FREQ*beatFreqRatio*dt;
          var cycFracG=(phase%(2*Math.PI))/(2*Math.PI); if(cycFracG<0)cycFracG+=1;
          if(cycFracG<lastCyc){ beatDepth=depthCmd; beatFreqRatio=freqRatioT; }
          lastCyc=cycFracG;
          wingPos=Math.sin(phase)*clamp(beatDepth,0,1.12);
          var clapTG=clamp((0.35+0.75*demand)*CLAPM,0,1); if(now<takeoffUntil)clapTG=1;
          clapAmt+=(clapTG-clapAmt)*Math.min(1,dt*5);
          clapProf=clapProfile(cycFracG)*clapAmt;
        } else {
          clapProf=0;
          wingPos+=((0.95)-wingPos)*Math.min(1,dt*3);
        }
        pitchRot*=Math.exp(-3*dt);
        return { bob:0, bank:0, pitch:pitchRot };
      }
    }
    if(foldAmt>0.001){ foldAmt+=(0-foldAmt)*Math.min(1,dt*2); if(foldAmt<0.01)foldAmt=0; }
    /* glide scheduling, judged on the butterfly's own trajectory:
       the descent clock is leaky, so a hand that truly leads it
       downward is answered with glides even in follow flight; a
       second door opens when the stroke is at its floor and the
       animal is still rising — spare lift is spent coasting. The
       last stretch of an approach to a perch is never glided:
       inside ~160px in fly mode no glide may begin, because a
       landing is flapped and flared in, not coasted into — and a
       glide begun further out ends at that same line, so the last
       stretch is powered in fact, not only in intention */
    /* in the acknowledgment the chase distance is the circuit
       point's, which sits close by design; glide entry and exit
       are judged against the anchor instead, or the circuit would
       strangle every glide and erase the species' different
       characters. In transit the target IS the anchor, and glides
       are judged as in any directed flight. */
    var circAnchor=(mode==='attend'&&attend&&attend.phase!=='transit')?attend:((mode==='amble'&&sugg&&sugg.phase==='loiter')?sugg:null);
    var attCircuit=!!circAnchor;
    var aDist=attCircuit?Math.sqrt((bx-circAnchor.x)*(bx-circAnchor.x)+(by-circAnchor.y)*(by-circAnchor.y)):dist;
    var circPVy=(circAnchor&&circAnchor===attend)?attendPVy:amblePVy;
    var condDesc=(gravMode==='radial') ? (va<vaDes-0.06 && (attCircuit?aDist>45:dist>85)) : (attCircuit ? (circPVy>8 && aDist>45) : (vy>30 && dvy>5 && dist>85));
    descentMeter=clamp(descentMeter+(condDesc?dt:-0.45*dt),0,2);
    if(gliding){
      glideTime+=dt;
      if(glideTime>GLIDECAP || (attCircuit ? aDist>230 : dist<70) || (mode==='fly'&&dDest<160) || rhoRel<0.03 || (gravMode==='radial' ? (va>vaDes+0.02) : (vy<5))){ gliding=false; flapTime=0; }
    } else {
      flapTime+=dt;
      if(rhoRel>=0.03 && flapTime>=2.2 && descentMeter>0.45 && (mode!=='fly'||dDest>160)){ gliding=true; glideKind='descent'; glideTime=0; }
      else if(rhoRel>=0.03 && flapTime>=0.4 && depthCmd<=DEPTH_MIN+0.005 && (gravMode==='radial' ? (va<vaDes-0.05) : (vy<dvy-15)) && (attCircuit?aDist>45:dist>85) && (mode!=='fly'||dDest>160)){ gliding=true; glideKind='coast'; glideTime=0; }
    }
    var dsCurve=0, usCurve=0, flingCurve=0;
    var freqNow=BASE_FREQ*beatFreqRatio*((mode==='fly')?0.85+0.15*flare:1);
    if(gliding){
      clapProf=0;
      wingPos+=((-0.72)-wingPos)*Math.min(1,dt*7);
    } else {
      phase+=2*Math.PI*freqNow*dt;
      var cycFrac=(phase%(2*Math.PI))/(2*Math.PI); if(cycFrac<0)cycFrac+=1;
      if(cycFrac<lastCyc){ beatDepth=depthCmd; beatFreqRatio=freqRatioT; }
      lastCyc=cycFrac;
      wingPos=Math.sin(phase)*clamp(beatDepth,0,1.12);
      dsCurve=Math.pow(Math.max(0,Math.sin(phase)),1.5);
      usCurve=Math.pow(Math.max(0,-Math.sin(phase)),1.5);
      var clapTarget=clamp((0.35+0.75*demand)*CLAPM,0,1);
      if(now<takeoffUntil||(mode==='fly'&&now-flyStart<1200)) clapTarget=1;
      clapAmt+=(clapTarget-clapAmt)*Math.min(1,dt*5);
      clapProf=clapProfile(cycFrac)*clapAmt;
      var u2=cycFrac*2*Math.PI;
      flingCurve = u2<1.15 ? Math.exp(-Math.pow((u2-0.30)/0.32,2)) : 0;
    }
    /* forces: gravity always — down the screen in stage geometry,
       or out along the depth axis in radial geometry, where the
       same lift balance is fought over altitude instead of height */
    var ax=0, ay=(gravMode==='stage')?G0*gRel:0;
    var sp=Math.sqrt(vx*vx+vy*vy);
    if(gliding){
      /* the wing as a wing: lift perpendicular to the motion, drag
         along it, both from the air — the sink is whatever the
         balance gives, never a number set by hand */
      if(sp>1){
        var ux=vx/sp, uy=vy/sp, ppx=-uy, ppy=ux;
        if(ppy>0){ ppx=-ppx; ppy=-ppy; }
        var gLift=KL_G*rhoRel*sp*sp;
        ax+=(gravMode==='stage'?ppx*gLift:0) - (KD*rhoRel*sp+0.35*rhoRel)*vx;
        ay+=(gravMode==='stage'?ppy*gLift:0) - (KD*rhoRel*sp+0.35*rhoRel)*vy;
        if(gravMode==='radial') va+=(gLift*0.85-G0*gRel)*KR*dt;
      } else if(gravMode==='radial'){ va+=(0-G0*gRel)*KR*dt; }
    } else {
      var bD2=beatDepth*beatDepth, bF2=beatFreqRatio*beatFreqRatio;
      var liftPulse=L0*rhoRel*bD2*bF2*(dsCurve+0.12*usCurve);
      if(gravMode==='stage') ay-=liftPulse;
      else va+=(liftPulse-G0*gRel)*KR*dt;
      var dl=Math.sqrt(dvx*dvx+dvy*dvy);
      if(dl>4){
        var thrustCmd=clamp((Math.abs(evx)+0.35*Math.abs(evy))/180,0,1);
        /* the soft zone again, on the pulses themselves: near the
           target the beats answer more gently, so arrival settles
           instead of orbiting on full-strength corrections */
        if(dist<48) thrustCmd*=0.35+0.65*(dist/48);
        var pulse=0.45*dsCurve+2.6*flingCurve*(0.30+0.70*clapAmt)*(1+0.22*clapAmt);
        var tAcc=T0*rhoRel*bD2*bF2*pulse*thrustCmd;
        ax+=dvx/dl*tAcc; ay+=dvy/dl*tAcc;
      }
      /* drag: quadratic at speed, plus the linear viscous term that
         dominates at a small flier's low speeds — the same in every world */
      ax-=(KD*rhoRel*sp+0.35*rhoRel)*vx; ay-=(KD*rhoRel*sp+0.35*rhoRel)*vy;
    }
    vx+=ax*dt; vy+=ay*dt;
    /* the approach brake: on the last stretch of a landing
       approach the animal sheds the part of its velocity that
       exceeds the desired velocity — the overshoot, which is the
       arrival orbit's whole energy. An earlier form damped all
       velocity toward zero inside 60 px and measured well on
       Earth, but on Titan it ate the approach itself: there the
       final approach is a creep of a few pixels a second, and a
       brake that cannot tell creep from overshoot stalls it
       outside the grab for the better part of a minute. Braking
       only the excess leaves every world's own approach speed —
       Earth's glide in, Titan's creep — exactly as the controller
       commanded it, and takes the orbit's energy out of each pass.
       The grab's window and the settle are untouched. */
    if(mode==='fly'&&dist<60&&rhoRel>=0.03){ var bk=Math.exp(-2.2*dt); vx=dvx+(vx-dvx)*bk; vy=dvy+(vy-dvy)*bk; }
    bx+=vx*dt; by+=vy*dt;
    /* the fourth wall in the body: while the light is inside a
       menu the gate has not opened for, plain following may not
       carry the animal onto the surface — the border is a real
       edge to a follower, which slides along it toward the border
       station instead of overshooting onto the panel. Flights,
       summonses and the animal's own choices are not followers,
       and surfaces never block them (see liftTick). */
    if(mode==='follow'&&lightMenuKey&&!menuGate){
      var lds=env.drawer(lightMenuKey), mr2=lds?lds.rect:null;
      if(mr2){
      if(bx>mr2.left&&bx<mr2.right&&by>mr2.top&&by<mr2.bottom){
        var edl=bx-mr2.left, edr=mr2.right-bx, edt=by-mr2.top, edb=mr2.bottom-by;
        var emn=Math.min(edl,edr,edt,edb);
        if(emn===edl){ bx=mr2.left-2; vx=Math.min(vx,0); }
        else if(emn===edr){ bx=mr2.right+2; vx=Math.max(vx,0); }
        else if(emn===edt){ by=mr2.top-2; vy=Math.min(vy,0); }
        else { by=mr2.bottom+2; vy=Math.max(vy,0); }
      }
    }
    }
    if(bx<14){ bx=14; vx=Math.max(vx,0); } if(bx>env.W()-14){ bx=env.W()-14; vx=Math.min(vx,0); }
    if(by<20){ by=20; vy=Math.max(vy,0); }
    if(gravMode==='stage'&&by>=floorY()){ by=floorY(); if(vy>0)vy=0; grounded=true; }
    if(gravMode==='radial'){
      /* the depth axis: drag, integration, and the recession drift —
         as it falls away it also dwindles outward along its own ray
         from the awareness point, toward its own constellations */
      va-=va*(0.4+0.3*rhoRel)*dt;
      altA=clamp(altA+va*dt,0,1);
      if(altA<=0){ altA=0; if(va<0)va=0; }
      if(va<0){
        var rdx=bx-env.W()/2, rdy=by-env.H()/2, rl=Math.sqrt(rdx*rdx+rdy*rdy);
        if(rl>1){ var drift=-va*55*dt; bx+=rdx/rl*drift; by+=rdy/rl*drift; }
      }
    }
    lastDist=dist;
    var bob=gliding ? Math.sin((now-t0)/700)*0.9 : -4.6*dsCurve*clamp(beatDepth,0.4,1.2);
    pitchBlend += ((gliding?1:0)-pitchBlend)*Math.min(1,dt*6);
    pitchRot = (-10*Math.sin(phase-0.8))*(1-pitchBlend) + 3*pitchBlend;
    /* banking: a base tilt toward travel, plus the extra bank on hard
       lateral moves (+2 to 5 degrees), eased as on the animation pages */
    var baseBank=clamp(vx*0.05,-14,14);
    var hard=Math.max(0,Math.abs(vx)-260);
    var bankTgt=(vx>0?1:-1)*Math.min(5,hard*0.02);
    bankSm+=(bankTgt-bankSm)*Math.min(1,dt*(Math.abs(bankTgt)>Math.abs(bankSm)?8:3));
    return { bob:bob, bank:baseBank+bankSm, pitch:pitchRot };
  }
  var headTgt=null, headSm=0, headLast=null, headRest=false;
  var headHist=[];
  function headingTick(dt){
    var hNow=env.now();
    headHist.push({t:hNow,x:bx,y:by});
    while(headHist.length>2&&headHist[0].t<hNow-1900) headHist.shift();
    var h0=headHist[0];
    for(var hi=0;hi<headHist.length;hi++){ if(headHist[hi].t<=hNow-1500) h0=headHist[hi]; else break; }
    var hdx=bx-h0.x, hdy=by-h0.y, hTravel=Math.sqrt(hdx*hdx+hdy*hdy);
    /* the reading is taken until the doorstep, and no longer:
       inside the last sixty pixels of a rest-bound flight the
       milling after a missed first pass is station-keeping,
       not arrival, and a reading that keeps sliding into it
       reads the milling instead of the leg. The window is
       long — about a second and a half — for the same reason:
       read at the doorstep's threshold, it still spans the
       sustained travel that brought him there */
    if(hTravel>=30&&catchT<0&&!doorstep&&mode!=='rest') headLast=Math.atan2(-hdx,-hdy);
    if(mode==='rest'){
      if(!headRest){ headRest=true; if(headTgt===null) headTgt=(headLast!==null)?headLast:headSm; }
    } else {
      headRest=false;
      if(catchT>=0){ if(headLast!==null) headTgt=headLast; else if(headTgt===null) headTgt=headSm; }
      else {
        var hsp=Math.sqrt(vx*vx+vy*vy);
        if(hsp>40){ headTgt=Math.atan2(-vx,-vy); }
        else headTgt=null;
      }
    }
    if(headTgt!==null){
      var hdd=((headTgt-headSm+Math.PI*3)%(Math.PI*2))-Math.PI;
      headSm+=hdd*Math.min(1,dt*4);
    }
  }
  /* THE single composition point, as on the flight page — in radial
     geometry the scale carries the depth axis: near is full size,
     far is a dwindling point among the stars. The heading turns
     the whole animal — headSm, the sim's smoothed heading (0 =
     head north); CSS rotation runs clockwise where the heading
     convention runs counter to it, hence the sign — and bank and
     pitch lean it within that facing. */
  var glideSamples=[], depthSamples=[], logStarted=false;
  function glideShare(){
    if(!glideSamples.length) return 0;
    var g=0,t=0;
    for(var i=0;i<glideSamples.length;i++){ g+=glideSamples[i][1]; t+=glideSamples[i][2]; }
    return t>0 ? 100*g/t : 0;
  }
  function cancelWander(){
    if(!wanderActive) return;
    wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false;
    if(mode==='fly'){ mode='follow'; flyDest=null; }
    else if(mode==='goal'||mode==='hold'){ clearGoal(); }
  }
  /* a click-summon supersedes volition outright: the state is
     cleared without touching the mode, because the summon itself
     is about to set the new one */
  function clearVolition(){
    wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false;
  }
  /* a live recommendation flavours a self-chosen departure: the
     perch nearest the pointed-at sky is favoured — not commanded,
     favoured, at a chance — because that is the whole of a
     recommendation's power over the animal's own choices */
  function suggBiasedPerch(opts){
    if(sugg&&sugg.phase==='pending'&&env.rand()<0.65){
      var best=null, bd=Infinity;
      for(var i=0;i<opts.length;i++){
        var ddx=opts[i].x/100*env.W()-sugg.x, ddy=opts[i].y/100*env.H()-sugg.y, dd=ddx*ddx+ddy*ddy;
        if(dd<bd){ bd=dd; best=opts[i]; }
      }
      if(best) return best;
    }
    return opts[Math.floor(env.rand()*opts.length)];
  }
  function startWander(now){
    wanderActive=true; wanderStart=now; wanderBudget=26000+env.rand()*16000; wanderHomeBox=false; wanderFromPerch=false;
    var opts=perchOptions(restPerch);
    if(opts.length){
      wanderLeg=1;
      flyToPerch(suggBiasedPerch(opts));
    } else { wanderActive=false; }
  }
  function startPerchVolition(now){
    wanderActive=true; wanderStart=now; wanderBudget=26000+env.rand()*16000; wanderFromPerch=true;
    if(restOnBox){
      /* box gravity: a flutter around the open box, then home to
         its edge — never a wander to distant perches while the
         box is open */
      wanderLeg=2; wanderHomeBox=true; wanderHome=null;
      var bp=boxPerch();
      var angB=env.rand()*Math.PI*2, radB=130+env.rand()*100;
      var gxB=clamp(bp.x+Math.cos(angB)*radB,40,Math.max(41,env.W()-40));
      var gyB=clamp(bp.y-40-env.rand()*110,50,Math.max(51,env.H()-160));
      setGoal(gxB,gyB,'a notion of its own');
      return;
    }
    var opts=perchOptions(restPerch);
    if(restPerch&&opts.length&&env.rand()<0.38){
      wanderLeg=1; wanderHomeBox=false;
      flyToPerch(suggBiasedPerch(opts));
    } else if(restPerch){
      /* the favoured outcome: out on a short local flutter, hold
         a moment, and home to the same perch */
      wanderLeg=2; wanderHome=restPerch; wanderHomeBox=false;
      var ang3=env.rand()*Math.PI*2, rad3=180+env.rand()*140;
      /* a live recommendation flavours the flutter's direction:
         the notion leans toward the pointed-at sky, loosely —
         a lean, not a steering */
      var suggLive=(sugg&&sugg.phase==='pending');
      if(suggLive) ang3=Math.atan2(sugg.y-by,sugg.x-bx)+(env.rand()-0.5)*1.7;
      var gx3=clamp(bx+Math.cos(ang3)*rad3,40,Math.max(41,env.W()-40));
      var gy3=suggLive?clamp(by+Math.sin(ang3)*rad3,60,Math.max(61,env.H()-170)):clamp(by-70-env.rand()*130,60,Math.max(61,env.H()-170));
      setGoal(gx3,gy3,'a notion of its own');
    } else { wanderActive=false; }
  }
  function wanderTick(now){
    if(wanderActive){
      if(wanderLeg===2&&mode==='hold'&&now-holdSince>holdBeat){
        if(wanderHomeBox){ wanderLeg=3; startFlight(); }
        else if(wanderHome){ wanderLeg=3; flyToPerch(wanderHome); }
      }
      if(now-wanderStart>wanderBudget){ wanderActive=false; wanderLeg=0; wanderHomeBox=false; wanderFromPerch=false; wanderNext=now+30000+env.rand()*30000; }
      return;
    }
    if(mode==='attend'&&attend){
      /* the summons sequence (Greg's ruling, Dec 5): not volition,
         and not gated by the wander switch or the light. Transit
         ends when the animal reaches the point; the acknowledgment
         runs the length drawn for this click; then, if the box is
         still open, the animal goes and joins it — a directed
         flight to its edge and a landing, perch tenacity from
         there. If the box has been closed meanwhile, the summons
         is simply over and the light has the animal again. If the
         world will not let it fly, it keeps acknowledging and
         retries: nothing rescues it, and nothing hurries it. */
      var adx2=attend.x-bx, ady2=attend.y-by;
      if(attend.phase==='transit'){
        if(Math.sqrt(adx2*adx2+ady2*ady2)<60){ attend.phase='ack'; var amn=(attend.ackMin!=null?attend.ackMin:ACK_MIN), amx=(attend.ackMax!=null?attend.ackMax:ACK_MAX); attend.ackEnd=now+amn+env.rand()*(amx-amn); }
      } else if(now>=attend.ackEnd){
        if(attend.onAck){ var acb=attend.onAck; attend=null; mode='follow'; acb(); return; }
        if(cardOpen){
          if(canFly()){ attend=null; startFlight(true); }
          else attend.ackEnd=now+1500;
        } else { attend=null; mode='follow'; }
      }
      return;
    }
    if(!wanderOn||!seen) return;
    /* a grounded animal has no volition to run — except a rest
       that finds itself on the ground (a gravity switch in a
       no-air world sets a perched animal down at the base): its
       dwell is a live exit and must keep running (see groundTick) */
    if(grounded&&mode!=='rest') return;
    if(mode==='rest'){
      /* the dwell: nothing but the animal's own clock runs here.
         The light may do what it likes; it is not consulted. */
      if(!canFly()){ dwellEnd=Math.max(dwellEnd,now+3000); return; }
      /* the box sit in service does not run on this clock at
         all: no expiry, no renewal draw, no volition flight —
         he stays until the box is done and the release door
         speaks. The ground's claim is the one carve-out: a rest
         set down at the base is not on the box any more in any
         way that matters, and it keeps the dwell below as its
         live exit (see groundTick). */
      if(restBoxService&&restOnBox&&!grounded) return;
      if(now<dwellEnd||walkX!==null){ menuWalkTick(now); return; }
      if(env.rand()<0.5){ dwellEnd=now+DWELL_MIN+env.rand()*(DWELL_MAX-DWELL_MIN);
        chooseRestMode(true);
        /* a stay on a pinned menu's edge sometimes includes a
           short walk along it — occasional by construction: only
           on a stay-decision, and only sometimes then */
        if(restPerch&&restPerch.kind==='menu'&&env.rand()<0.35) startMenuWalk();
        else if(restPerch&&restPerch.kind==='host'&&restPerch._walk&&env.rand()<0.35) startHostWalk();
        return; }
      startPerchVolition(now);
      return;
    }
    if(mode!=='follow') return;
    if(!ownThing) return;
    if(cardOpen) return;
    if(!canFly()) return;
    if(now>=wanderNext) startWander(now);
  }
  /* ============ the sentinel: the code watches over him ============
     Greg's design (Dec 7): the substrate carries randomness in its
     clocks so that no two fixed cycles can phase-lock into a trap
     (the decorrelated draws above), and above the substrate sits a
     watchman. The sentinel is a small supervisor inside the sim.
     It keeps a stillness episode: a span in which nothing has
     happened — the mode unchanged, the errand unchanged, no dwell
     renewed, no state event of any kind — and the animal has
     never strayed more than a few dozen pixels from where the
     episode began. If such an episode outlasts a drawn patience
     (forty to sixty seconds, drawn afresh each episode, and set
     beyond the longest stillness this animal can legitimately
     keep), the sentinel frees him IN CHARACTER: the spent errand
     is set down and a fresh volitional act is issued through his
     own goal machinery — a new notion, flown by his own wings.
     Never a teleport, never a hard reset of state.
     Its restraints are as much the design as its power: it never
     watches a rest (a perched animal's stillness is tenacity,
     and a renewed dwell is an event that would reset the watch
     anyway), never an attendance or a summoned flight (a summons
     is the visitor's, and finishes first), never plain following
     (holding station at the light is service, not stuckness), and
     never a grounded animal or a world without air — a no-air
     stillness is the world's doing, not the animal's, and the
     ground has machinery of its own. In healthy operation it
     should simply never be seen to act; the dials panel keeps a
     quiet line saying whether it ever has. */
  var SENT_PAT_MIN=40000, SENT_PAT_MAX=60000;
  var sentAx=0, sentAy=0, sentMaxDev=0, sentSince=0, sentPatience=50000, sentSig=null, sentCount=0, sentLastText='';
  function sentSignature(){
    return mode+'|'+(goal?goal.name+'@'+Math.round(goal.x)+','+Math.round(goal.y):'')+'|'+(attend?attend.phase:'')+'|'+(sugg?sugg.phase:'')+'|'+(restPerch?restPerch.n:'')+'|'+dwellEnd+'|'+(wanderActive?1:0)+'|'+(walkX!==null?1:0)+'|'+(grounded?1:0);
  }
  function sentEpisode(now){
    sentAx=bx; sentAy=by; sentMaxDev=0; sentSince=now; sentSig=sentSignature();
    sentPatience=SENT_PAT_MIN+env.rand()*(SENT_PAT_MAX-SENT_PAT_MIN);
  }
  function sentinelStir(now){
    sentCount++;
    sentLastText=env.wallText();
    if(mode==='amble') sugg=null;
    if(mode==='fly') flyDest=null;
    clearGoal();
    if(mode==='amble'||mode==='fly') mode='follow';
    /* under its own time the stir is a fresh notion, issued
       through the same volition door as any other; in service
       the stir is simply the return to the light */
    if(ownThing&&wanderOn&&canFly()) startWander(now);
    sentEpisode(now);
  }
  function sentinelTick(now){
    var eligible=(mode==='hold'||mode==='goal'||mode==='amble'||(mode==='fly'&&!flightSummoned));
    if(!eligible||grounded||!canFly()||!seen){ sentEpisode(now); return; }
    var dx=bx-sentAx, dy=by-sentAy, dev=Math.sqrt(dx*dx+dy*dy);
    if(dev>sentMaxDev) sentMaxDev=dev;
    if(sentSig!==sentSignature()||sentMaxDev>64){ sentEpisode(now); return; }
    if(now-sentSince>sentPatience) sentinelStir(now);
  }
  /* ============ its own time: the engagement layer ============
     The trigger and the handover for the autonomy state declared
     above. Entry is judged here, once a frame, against the
     commitment boundary: a summons in motion (attendance, any
     flight already under way, travel toward a clicked point)
     finishes first, and a perch a click put the animal on is not
     taken from that click by the clock. From the free states the
     takeover is immediate: following hands over by starting a
     self-chosen flight on the spot; holding station at a clicked
     point is released and the same flight follows; its own
     states — a perch it chose, a flutter of its own — simply
     continue, now under its own time. While its time is its own,
     wanderTick's dwell machinery and this layer's follow-branch
     keep it choosing; nothing here adds a behaviour. */
  /* the auric burst: fired on the false-to-true edge of ownThing,
     and nowhere else — not on the return to service, not on load.
     engageTick is the only place that edge happens (the wander
     toggle hands time back, and hands it over only through this
     same gate), so the bloom is tied to the flag itself. It is a
     DOM halo above both body renderings, centred on the animal. */
  function engageTick(now){
    if(ownThing||!wanderOn||!seen) return;
    if(grounded&&mode!=='rest') return;
    if(now-lastEngage<throttleMs) return;
    if(mode==='attend'||mode==='fly'||mode==='goal') return;
    if(mode==='rest'&&restSummoned) return;
    if(mode==='hold'&&!wanderActive) clearGoal();
    ownThing=true; ownSince=now;
    env.emit('burst');
    if(mode==='follow'&&canFly()&&!cardOpen) startWander(now);
  }
  /* the handover back: the first engagement ends its own time at
     once. Off a perch of its own choosing the departure is real —
     the mode change is the takeoff: simStep sees the rest end and
     sets the takeoff clap, and the fold and bask ease back out in
     the render; nothing teleports. Mid-flight, its errand is
     cancelled and the light has it again. A perch a summons owns
     cannot be under its own time, so it is never departed here. */
  function exitOwnThing(){
    if(!ownThing) return;
    ownThing=false; ownSince=0;
    if(mode==='amble'){ sugg=null; mode='follow'; }
    else if(mode==='rest'&&!restSummoned){
      clearVolition();
      restPerch=null; restOnBox=false;
      mode='follow';
    } else if(wanderActive){
      cancelWander();
    }
  }
  function noteEngage(){
    lastEngage=env.now();
    if(ownThing) exitOwnThing();
  }
  /* a summons settles the deferred press at once: the handover
     out of its own time happens, as it always has for a click on
     a thing — the deferral exists only so that a point at the
     empty sky does not have to mean it */
  function summonsEngage(){
    pendingRevoke=false;
    lastEngage=env.now();
    if(ownThing) exitOwnThing();
  }
  /* a press that became nothing — a press on the card, a press
     released off everything — is engagement after all; the
     deferral is brief, and this is its resolution */
  function revokeTick(now){
    if(pendingRevoke&&now-pendingRevokeAt>700){ pendingRevoke=false; if(ownThing) exitOwnThing(); }
  }
  function plantSuggestion(x,y){
    pendingRevoke=false;
    sugg={ x:x, y:y, r:SUGG_RMIN+env.rand()*(SUGG_RMAX-SUGG_RMIN),
      plantedAt:env.now(), phase:'pending', considerAt:0, loiterEnd:0,
      ttl:38000+env.rand()*20000, goBound:24000+env.rand()*16000,
      th:env.rand()*6.283, prec:env.rand()*6.283, ph:env.rand()*6.283,
      dir:env.rand()<0.5?-1:1, revAt:0 };
    /* a newer point replaces an older one, even mid-amble: the
       animal sets the old errand down, returns to following, and
       the beat runs again for the new one */
    if(mode==='amble') mode='follow';
  }
  /* ============ the recommendation: the machine ============
     Once a frame the suggestion is considered. It is taken up
     only from the free states — plain following, or the animal's
     own hold in a wandering (the hold is a pause in its own
     business; when the beat ends there, the homing leg is set
     down in the suggestion's favour) — and only after a beat of
     one to three seconds spent in that free state: the finish of
     the current moment, which reads as temperament, not lag.
     Commitments — a summons in any phase, a flight, a rest — are
     never interrupted; the suggestion waits under them, and
     under a rest it can do no more than flavour the leaving when
     the leaving comes (see the volition choices). */
  function suggTick(now){
    if(!sugg) return;
    if(sugg.phase==='pending'&&now-sugg.plantedAt>(sugg.ttl||SUGG_TTL)){ sugg=null; return; }
    if(mode==='amble'){
      if(sugg.phase==='going'){
        var sdx=sugg.x-bx, sdy=sugg.y-by;
        /* the via is passed, not landed on: near enough is past */
        if(sugg.via&&!sugg.viaDone){
          var vdx=sugg.via.x-bx, vdy=sugg.via.y-by;
          if(Math.sqrt(vdx*vdx+vdy*vdy)<80) sugg.viaDone=true;
        }
        /* arrival is the neighbourhood, never the point; and the
           going is bounded — half a minute of ambling without
           reaching the area is itself an arrival of a kind, and
           the loiter's circuit, drawn around the point, gathers
           the animal in from wherever the bound finds it */
        if(Math.sqrt(sdx*sdx+sdy*sdy)<sugg.r||now-sugg.plantedAt>(sugg.goBound||30000)){
          sugg.phase='loiter';
          sugg.loiterEnd=now+10000+env.rand()*10000;
          sugg.revAt=now+14000+env.rand()*16000;
        }
      } else if(sugg.phase==='loiter'&&now>=sugg.loiterEnd){
        sugg=null; mode='follow';
        /* under its own time, its life resumes at its own pace —
           not on the recommendation's heels */
        if(ownThing) wanderNext=now+6000+env.rand()*6000;
      }
      return;
    }
    if(sugg.phase!=='pending') return;
    /* a commitment — a summons in any phase, a flight, a rest, a
       goal that is not its own — restarts the beat: the moment it
       was finishing was replaced, not paused. A graze of the
       ground or a frame of not-yet-seen only pauses it: the beat
       is measured in the animal's free time, and a butterfly that
       brushes the wildflowers while following has not been
       claimed by anything */
    var committed=(mode==='attend'||mode==='fly'||mode==='rest'||mode==='goal'||(mode==='hold'&&!wanderActive));
    if(committed){ sugg.considerAt=0; return; }
    if(!seen||grounded) return;
    var free=(mode==='follow')||(mode==='hold'&&wanderActive);
    if(!free){ sugg.considerAt=0; return; }
    if(!sugg.considerAt){ sugg.considerAt=now+1000+env.rand()*2000; return; }
    if(now<sugg.considerAt||!canFly()) return;
    if(wanderActive) clearVolition();
    /* the amble's route: for any real distance, the animal does
       not take the direct line — it routes by way of a point of
       its own, well off the line (two-fifths to three-fifths of
       the journey, to a side), and flies the two legs in its
       wandering character. A detour is what an amble IS; a
       perturbed straight line measured 1.05–1.30 against the
       summons' 1.07, which is a direct flight in all but name */
    sugg.via=null; sugg.viaDone=false;
    var d0=Math.sqrt((sugg.x-bx)*(sugg.x-bx)+(sugg.y-by)*(sugg.y-by));
    if(d0>240){
      /* the side is chosen for the room it has: a detour whose
         point falls outside the stage gets clamped back onto
         the direct line and stops being a detour at all
         (measured: a floor-side via on a low diagonal read 1.02) */
      var latF=0.42+env.rand()*0.16, mx=bx+(sugg.x-bx)*0.5, my=by+(sugg.y-by)*0.5;
      var pxn=-(sugg.y-by)/d0, pyn=(sugg.x-bx)/d0;
      var mkVia=function(s){ return { x:mx+pxn*latF*d0*s, y:my+pyn*latF*d0*s }; };
      var inStage=function(p){ return p.x>=40&&p.x<=env.W()-40&&p.y>=50&&p.y<=env.H()-120; };
      var s0=env.rand()<0.5?-1:1, vA=mkVia(s0), vB=mkVia(-s0);
      var vPick=inStage(vA)?vA:(inStage(vB)?vB:vA);
      sugg.via={ x:clamp(vPick.x,40,Math.max(41,env.W()-40)),
                 y:clamp(vPick.y,50,Math.max(51,env.H()-120)) };
    }
    sugg.phase='going';
    sugg.pathPx=0; sugg.sx=bx; sugg.sy=by; sugg.lastX=bx; sugg.lastY=by;
    mode='amble';
  }
  /* ============ the ground: the episode machine ============
     Once a frame, the grounded episode is kept. The first frame
     that finds the animal on the ground opens the episode and
     draws its beat; while the beat runs, simStep's grounded
     branch holds every departure (the epOpen gate), whatever is
     asking — the touch is gathered through. At the beat's end
     the choice is read off the animal's state, once:
       — a live errand (mode 'fly': a perch flight, summoned or
         self-chosen; mode 'attend': a summons being answered)
         resumes: groundGo sends it legs-first to the perch it
         still wants, and the ordinary catch completes the
         landing. This is the never-stuck fix: the old rule asked
         the target to be fifty pixels above the floor, and a
         grass tip is not, so a flight that touched down short of
         one sat in 'fly' mode on the ground forever.
       — a rest that finds itself grounded (a gravity switch in
         a no-air world set it down) is left to its dwell, which
         wanderTick now runs for grounded rests; the decision
         only marks the episode decided, so the dwell's own
         departures may leave by the purposeful-flight door.
       — its own business, goal spent (a wandering): the touch
         ends the errand, and it departs legs-first to the
         nearest genuine perch, as a fresh volition flight.
       — a recommendation taken up (mode 'amble'): the touch is
         the amble's full stop. The suggestion is spent, and it
         departs back to the light.
       — a notion (mode 'goal'/'hold' not under the wander):
         it resumes the notion, legs-first.
       — plain following: nothing is decided for it; the light's
         own rule judges the leaving, as it always has.
     If the world will not let it fly, no decision is taken: the
     episode waits for air with the beat already served, so the
     return of flight is answered at once. Nothing here fences
     the glide: a flight may still coast down and touch — it
     simply may not stay. */
  function nearestPerch(){
    var opts=perchOptions(restPerch), best=null, bd=Infinity;
    for(var i=0;i<opts.length;i++){
      var X=opts[i].x/100*env.W()-bx, Y=opts[i].y/100*env.H()-by, d=X*X+Y*Y;
      if(d<bd){ bd=d; best=opts[i]; }
    }
    return best;
  }
  function groundTick(now){
    if(!grounded||gravMode!=='stage'){ groundSince=0; groundDecided=false; groundGo=false; return; }
    if(groundSince===0){ groundSince=now; groundBeat=1000+env.rand()*1000; groundDecided=false; groundGo=false; return; }
    if(groundDecided||!canFly()) return;
    if(now-groundSince<groundBeat) return;
    groundDecided=true;
    if(mode==='fly'||mode==='attend'){ groundGo=true; return; }
    if(mode==='rest') return;
    if(wanderActive){
      var np=nearestPerch();
      if(np){ wanderLeg=1; wanderHome=null; wanderHomeBox=false; flyToPerch(np); }
      groundGo=true;
      return;
    }
    if(mode==='amble'){ sugg=null; mode='follow'; groundGo=true; return; }
    if(mode==='goal'||mode==='hold'){ groundGo=true; return; }
    /* plain following: the light's own rule decides, as it
       always has — the episode is decided, nothing is forced */
  }
  /* ============ the fourth wall: the gate and the lift ============
     wallTick keeps the awareness state: which open menu the light
     is inside, how long it has dwelt there, and whether the gate
     onto that menu's surface has opened. The gate opens only on a
     continuous dwell of LINGER_MS with awareness on — quick passes
     and control adjustments never open it — and closes the moment
     the light leaves the menu or awareness is switched off. The
     gate steers plain following only (see simStep); a summons in
     progress is never diverted by menu business.
     wallTick also keeps the presence-held housekeeping: an
     unpinned drawer standing open with nobody in its hover group
     and no animal sitting on it should have a shelve pending. A
     perched animal's departure is exactly the event no pointer
     fires for, so the check runs here, a few times a second. */
  function wallTick(now){
    var mk=(px>-9000)?menuAtPoint(px,py):null;
    if(mk!==lightMenuKey){ lightMenuKey=mk; lightMenuSince=now; menuGate=false; }
    else if(mk&&wallAware&&!menuGate&&now-lightMenuSince>=LINGER_MS) menuGate=true;
    if(!wallAware&&menuGate) menuGate=false;
    /* the investigating latch: the gate opening onto a menu sets
       it; it holds while the animal remains on or at that menu's
       surface in plain following, and clears when the animal
       leaves the surface — so the presence that holds an unpinned
       menu out is the animal's, and lasts exactly as long as the
       animal does */
    if(menuGate&&lightMenuKey) investMenu=lightMenuKey;
    if(investMenu){
      var idr=env.drawer(investMenu), irct=idr?idr.rect:null;
      var onSurf=!!(idr&&idr.open&&irct&&mode==='follow'&&bx>irct.left-70&&bx<irct.right+70&&by>irct.top-70&&by<irct.bottom+70);
      /* the animal's following is a wide, soft orbit — it can swing
         well off the surface for a second while still attending
         the menu the visitor is using. While the visitor's light
         itself remains at the menu (in it, or just stepped out),
         the investigation has not ended, wherever the orbit has
         carried the animal; it ends when the light has gone AND
         the animal has left the surface. */
      var lightNear=!!(irct&&px>irct.left-40&&px<irct.right+40&&py>irct.top-40&&py<irct.bottom+40);
      if(!onSurf&&!lightNear) investMenu=null;
    }
    if(!wallTick.houseT||now-wallTick.houseT>450){
      wallTick.houseT=now;
      env.emit('drawerHousekeep');
    }
  }
  /* the never-behind lift. A menu that is out is a surface, and
     the animal renders above surfaces — all of them, always,
     whatever the awareness switch says. The test is the animal's
     whole body against the surface's rectangle: the lift takes
     hold the moment the body's edge reaches the surface's edge
     (while the animal is still wholly over sky, so the change of
     layer is invisible), and lets go only once the body is clear
     by a margin, so a crossing reads as one step onto the surface
     and one step off, never a flicker at the border. The same lift
     carries the 3D puppet's canvas (the canvas holds nothing but
     the animal, so raising it raises exactly the animal) and the
     auric bloom. A drawer that has just shelved still counts as a
     surface for a breath, while it slides away. */
  function surfRects(now){
    return env.surfaces(now);
  }
  function liftTick(now){
    var extX=SPECIES[speciesKey].size*0.58+6, extY=SPECIES[speciesKey].size*0.52+6;
    var rects=surfRects(now), lift=false;
    for(var i=0;i<rects.length;i++){ var r=rects[i], grow=surfLift?10:0;
      if(bx+extX>r.left-grow&&bx-extX<r.right+grow&&by+extY>r.top-grow&&by-extY<r.bottom+grow){ lift=true; break; }
    }
    surfLift=lift;
  }
  function touchStart(){ if(ownThing){ pendingRevoke=true; pendingRevokeAt=env.now(); lastEngage=env.now(); } else noteEngage(); }
  var SPECIES={
    monarch:{ name:'Monarch', size:62, freq:3.3, klg:0.0068, amp:1.00, clap:1.0, glideCap:1.4, restFold:0 },
    morpho:{ name:'Blue morpho', size:72, freq:2.9, klg:0.00918, amp:0.71, clap:1.0, glideCap:2.4, restFold:1 },
    blue:{ name:'Silvery blue', size:96, freq:4.2, klg:0.0068, amp:1.00, clap:1.0, glideCap:1.4, restFold:0 }
  };
  /* ===== data assembly: the sky, the perches, the ring =====
     The page draws all of this; the core owns the geometry. These
     builders replicate, field for field, what the page's combined
     buildSky / buildPerches / buildRing used to compute inline. */
  function skyPointData(sx, sy, name, key, groupKey, r, label){
    skyPtsFlat.push({ x:sx, y:sy, name:name, key:key, groupKey:groupKey, r:r, label:label });
  }
  function buildSkyData(){
    skyGroups=[]; skyPtsFlat=[];
    CONST.forEach(function(cn){
      var mnx=100,mxx=0,mny=100,mxy=0;
      cn.stars.forEach(function(s){ mnx=Math.min(mnx,s.x); mxx=Math.max(mxx,s.x); mny=Math.min(mny,s.y); mxy=Math.max(mxy,s.y); });
      cn.stars.forEach(function(s){
        var key=s.n+'@'+shortName(cn.name);
        skyPointData(s.x/100*env.W(), s.y/100*env.H(), s.n, key, cn.name, 2.2, true);
        if(s.shoulder) skyPointData((s.x+s.shoulder.dx)/100*env.W(), (s.y+s.shoulder.dy)/100*env.H(), 'Alcor', key, cn.name, 1.3, false);
      });
      skyGroups.push({ key:cn.name, cn:cn, hull:hullOf(cn.stars), fx1:mnx-5, fy1:mny-5, fx2:mxx+5, fy2:mxy+5, lone:null, _shim:false });
    });
    LONE.forEach(function(s){
      skyPointData(s.x/100*env.W(), s.y/100*env.H(), s.n, s.n, s.n, 2.2, true);
      skyGroups.push({ key:s.n, fx1:0, fy1:0, fx2:0, fy2:0, lone:{fx:s.x, fy:s.y}, _shim:false });
    });
    skyPtsFlat.push({ x:COMET_3I_POS.x/100*env.W(), y:COMET_3I_POS.y/100*env.H(), name:'3I/ATLAS', key:'3I/ATLAS', groupKey:'3I/ATLAS', r:1.7, label:false });
  }
  function layoutPerches(){
    var smallStage=env.W()<560;
    PERCHES.forEach(function(p){
      p._off=false;
      if(p.kind==='flower'||p.kind==='grass'){
        if(!flowersOn){ p._off=true; return; }
        if(p.kind==='flower'&&smallStage&&(p.s||1)<0.85){ p._off=true; return; }
      }
    });
    if(restPerch&&(restPerch.kind==='flower'||restPerch.kind==='grass')&&restPerch._off){ mode='follow'; restPerch=null; }
    if(flyDest&&flyDest.perchObj&&(flyDest.perchObj.kind==='flower'||flyDest.perchObj.kind==='grass')&&flyDest.perchObj._off){ mode='follow'; flyDest=null; if(wanderActive){ wanderActive=false; wanderLeg=0; wanderHome=null; } }
  }
  var RING_SPOTS=[ {x:14,y:6},{x:47,y:4.5},{x:78,y:6},{x:24,y:95},{x:58,y:96},{x:88,y:94.5},
                   {x:4.5,y:32},{x:4,y:64},{x:95.5,y:36},{x:96,y:68} ];
  function buildRingData(){
    ringFlowers=[];
    if(!flowersOn) return;
    RING_SPOTS.forEach(function(s){
      ringFlowers.push({ n:'a wildflower at the field\u2019s edge', x:s.x, y:s.y, kind:'flower', _glowV:0 });
    });
  }

  /* ===== the frame: one step of the animal's life, host-driven =====
     The page calls this from its rAF loop; the runner calls it on a
     virtual clock. The order is the page loop's own order. */
  var frameLast=null;
  function frame(now){
    if(frameLast===null) frameLast=now;
    var dt=Math.min(0.033,(now-frameLast)/1000); frameLast=now;
    revokeTick(now);
    engageTick(now);
    wanderTick(now);
    sentinelTick(now);
    suggTick(now);
    groundTick(now);
    wallTick(now);
    var r=simStep(dt, now);
    retireTick(now);
    if(mode==='amble'&&sugg){
      if(sugg.phase==='going'&&sugg.lastX!==undefined)
        sugg.pathPx+=Math.sqrt((bx-sugg.lastX)*(bx-sugg.lastX)+(by-sugg.lastY)*(by-sugg.lastY));
      sugg.lastX=bx; sugg.lastY=by;
    }
    headingTick(dt);
    prevBob=r.bob; prevBank=r.bank;
    /* the abdomen and legs ride the flight states (render preparation;
       the state lives here, the drawing is the host's) */
    var scT=(gravMode==='radial')?(0.25+0.85*altA):1;
    rScale+=(scT-rScale)*Math.min(1,dt*3.5);
    var farRestNow=(gravMode==='radial'&&altA<=0.001&&!canFly());
    var abdEnvT=(abdomenOn&&!gliding&&!grounded&&!farRestNow&&mode!=='rest')?clamp(beatDepth,0.1,1.15):0;
    abdEnv+=(abdEnvT-abdEnv)*Math.min(1,dt*6);
    abdAng=-11*Math.sin(phase)*abdEnv;
    var legT=0;
    if(mode==='rest'||catchT>=0) legT=1;
    else if(pushUntil&&now<pushUntil) legT=1;
    else if(mode==='fly') legT=clamp(1.25-lastDist/130,0,1);
    legExt+=(legT-legExt)*Math.min(1,dt*((catchT>=0)?9:5));
    /* telemetry sampling */
    glideSamples.push([now, gliding?dt:0, dt]);
    while(glideSamples.length&&glideSamples[0][0]<now-20000) glideSamples.shift();
    depthSamples.push([now, beatDepth]);
    while(depthSamples.length&&depthSamples[0][0]<now-1500) depthSamples.shift();
    liftTick(now);
    return r;
  }

  /* ===== the render snapshot: everything a drawing host needs ===== */
  function renderState(){
    return { bx:bx, by:by, vx:vx, vy:vy, px:px, py:py, phase:phase, wingPos:wingPos,
      gliding:gliding, glideKind:glideKind, foldAmt:foldAmt, clapProf:clapProf,
      beatDepth:beatDepth, beatFreqRatio:beatFreqRatio, depthCmd:depthCmd, mode:mode,
      catchT:catchT, restMode:restMode, restCycP:restCycP, restCycA:restCycA,
      restPerch:restPerch, restName:restName, restOnBox:restOnBox, restSummoned:restSummoned, restBoxService:restBoxService,
      dwellEnd:dwellEnd, attend:attend, sugg:sugg, goal:goal, flyDestName:flyDestName,
      legExt:legExt, legOff:legOff, tasteOff:tasteOff, legWin:legWin, tasteLeg:tasteLeg,
      tasteAmp:tasteAmp, tasteAt:tasteAt, walkX:walkX, walkRollNow:walkRollNow, walkBobNow:walkBobNow,
      abdAng:abdAng, headSm:headSm, headTgt:headTgt, headLast:headLast, doorstep:doorstep,
      rScale:rScale, gravMode:gravMode, altA:altA, grounded:grounded, ownThing:ownThing,
      seen:seen, hoverKey:hoverKey, lightMenuKey:lightMenuKey, surfLift:surfLift,
      sentCount:sentCount, sentLastText:sentLastText, speciesKey:speciesKey, skinKey:skinKey,
      worldName:worldName, gRel:gRel, rhoRel:rhoRel, prevBob:prevBob, prevBank:prevBank,
      pendingLog:pendingLog, cardOpen:cardOpen, pushUntil:pushUntil, lastDist:lastDist,
      BASE_FREQ:BASE_FREQ, DEPTH_MIN:DEPTH_MIN, DEPTH_MAX:DEPTH_MAX, AMP:AMP,
      throttleMs:throttleMs, wanderActive:wanderActive, ownSince:ownSince, lastEngage:lastEngage,
      abdomenOn:abdomenOn, legsOn:legsOn, flowersOn:flowersOn, wanderOn:wanderOn,
      wallAware:wallAware, menuGate:menuGate, investMenu:investMenu, va:va, restPos:restPos };
  }

  /* ===== the test-facing state (the page's __lab.state, verbatim) ===== */
  function state(){
    return { bx:bx, by:by, vx:vx, vy:vy, depthCmd:depthCmd, beatDepth:beatDepth,
      rateHz:BASE_FREQ*beatFreqRatio, gliding:gliding, glideKind:glideKind, grounded:grounded,
      groundMs:groundSince?Math.round(env.now()-groundSince):null, groundDecided:groundDecided, groundGo:groundGo,
      foldAmt:foldAmt, mode:mode, g:gRel, rho:rhoRel, depthInt:depthInt, demand:demand,
      glideShare:glideShare(), floorY:floorY(), canFly:canFly(), maxMeanLift:maxMeanLift(), catching:catchT>=0, wanderActive:wanderActive, wanderOn:wanderOn, idleMs:Math.round(env.now()-lastInteract),
      ownThing:ownThing, ownMs:ownThing?Math.round(env.now()-ownSince):0, engageIdleMs:Math.round(env.now()-lastEngage), throttleMs:throttleMs, restSummoned:restSummoned,
      sentStirs:sentCount, sentEpisodeMs:Math.round(env.now()-sentSince), sentPatienceMs:Math.round(sentPatience), sentMaxDev:Math.round(sentMaxDev), wanderBudgetMs:Math.round(wanderBudget), holdBeatMs:Math.round(holdBeat),
      retire: retirePending?{ target:retirePending.label, pending:retirePending.armed, departed:retirePending.departed, latencyMs:retirePending.latencyMs }:null,
      wingPos:wingPos, bob:prevBob, headSm:+headSm.toFixed(3), headTgt:(headTgt===null?null:+headTgt.toFixed(3)), headLast:(headLast===null?null:+headLast.toFixed(3)), pushMs:pushUntil?Math.max(0,Math.round(pushUntil-env.now())):0,
      gravMode:gravMode, altA:altA, va:va, rScale:rScale, abdAng:abdAng, legExt:legExt,
      dwellMs:(mode==='rest')?Math.max(0,Math.round(dwellEnd-env.now())):null, restOnBox:restOnBox, restBoxService:restBoxService,
      restMode:(mode==='rest')?restMode:null, restCycP:(mode==='rest')?+restCycP.toFixed(2):null, restCycA:(mode==='rest')?+restCycA.toFixed(2):null,
      fwAware:wallAware, fwGate:menuGate, fwMenu:lightMenuKey, fwDwellMs:lightMenuKey?Math.round(env.now()-lightMenuSince):0, fwLift:surfLift, fwInvest:investMenu, fwWalk:walkX!==null,
      restKind:restPerch?restPerch.kind:null, restMenu:(restPerch&&restPerch.kind==='menu')?restPerch.menu:null,
      attendName:(mode==='attend'&&attend)?attend.name:null,
      attendPhase:(mode==='attend'&&attend)?attend.phase:null,
      attendAckMs:(mode==='attend'&&attend&&attend.phase==='ack')?Math.max(0,Math.round(attend.ackEnd-env.now())):null,
      attendAnchor:(mode==='attend'&&attend)?{x:Math.round(attend.x),y:Math.round(attend.y)}:null,
      flyWp:(mode==='fly'&&flyDest&&flyDest.wp&&!flyDest.wpDone)?(function(){ var dd=flyDest.box?boxPerch():flyDest; return { x:Math.round(dd.x+(flyDest.wp.x-dd.x)*flyDest.wpF), y:Math.round(dd.y+(flyDest.wp.y-dd.y)*flyDest.wpF) }; })():null,
      sugg:sugg?{ x:Math.round(sugg.x), y:Math.round(sugg.y), r:Math.round(sugg.r), phase:sugg.phase, ageMs:Math.round(env.now()-sugg.plantedAt), considerInMs:sugg.considerAt?Math.max(0,Math.round(sugg.considerAt-env.now())):null, loiterMs:sugg.phase==='loiter'?Math.max(0,Math.round(sugg.loiterEnd-env.now())):null, pathPx:sugg.pathPx!==undefined?Math.round(sugg.pathPx):null, dispPx:sugg.sx!==undefined?Math.round(Math.sqrt((bx-sugg.sx)*(bx-sugg.sx)+(by-sugg.sy)*(by-sugg.sy))):null, viaDone:!!sugg.viaDone }:null,
      skin:skinKey,
      sinPhase:Math.sin(phase), flowersOn:flowersOn, abdomenOn:abdomenOn, legsOn:legsOn,
      farRest:(gravMode==='radial'&&altA<=0.001&&!canFly()) };
  }

  /* ===== host/test doors ===== */
  function applyProfile(spKey, skKey){
    var sp=SPECIES[spKey]; if(!sp) return false;
    speciesKey=spKey; skinKey=skKey;
    BASE_FREQ=sp.freq; KL_G=sp.klg; AMP=sp.amp; CLAPM=sp.clap; GLIDECAP=sp.glideCap; RESTFOLD=sp.restFold;
    lastInteract=env.now();
    return true;
  }
  function place(x,y,vxIn,vyIn,headIn){ bx=x; by=y; vx=vxIn||0; vy=vyIn||0; if(headIn!=null){ headSm=headIn; headTgt=headIn; } grounded=false; foldAmt=0; altA=0.95; va=0; seen=true; env.emit('seen'); }
  function onResize(){ if(mode==='rest'){ if(restPos){ bx=restPos.x; by=restPos.y; } else { var c=boxPerch(); bx=c.x; by=c.y; } } }
  function perchByName(name){ for(var i=0;i<PERCHES.length;i++){ if(PERCHES[i].n===name){ clearVolition(); flyToPerch(PERCHES[i],true); return true; } } refreshHost(); for(var j=0;j<HOSTP.length;j++){ if(HOSTP[j].n===name&&!HOSTP[j]._off){ clearVolition(); flyToPerch(HOSTP[j],true); return true; } } return false; }
  function perchPoint(name){ for(var i=0;i<PERCHES.length;i++){ if(PERCHES[i].n===name) return { x:PERCHES[i].x/100*env.W(), y:PERCHES[i].y/100*env.H() }; } for(var j2=0;j2<HOSTP.length;j2++){ if(HOSTP[j2].n===name) return hostPoint(HOSTP[j2].hostId); } return null; }

  /* ===== host perches and host doors (the port seam, Dec 7) =====
     A host page may register perches that live in its own geometry:
     real elements whose position is a function, re-read every frame
     in flight and at rest, exactly as a menu perch rides its drawer.
     Entry: { id, name, point()->{x,y}|null, dwell:[min,max] (optional),
              volition (default true), walk (bool), walkRange()->{lo,hi} } */
  var HOSTP=[];
  function hostPoint(id){ for(var i=0;i<HOSTP.length;i++){ if(HOSTP[i].hostId===id){ var pt=HOSTP[i]._entry.point(); return pt?{x:pt.x,y:pt.y}:null; } } return null; }
  function refreshHost(){ for(var i=0;i<HOSTP.length;i++){ var p=HOSTP[i]; var pt=p._entry.point(); if(pt){ p.x=pt.x/env.W()*100; p.y=pt.y/env.H()*100; p._off=false; } else p._off=true; } }
  function setHostPerches(list){ HOSTP=(list||[]).map(function(e){ return { n:e.name, kind:'host', hostId:e.id, x:0, y:0, _dyn:true, _walk:!!e.walk, _volition:e.volition!==false, _dwellMin:(e.dwell?e.dwell[0]:null), _dwellMax:(e.dwell?e.dwell[1]:null), _entry:e }; }); refreshHost(); }
  /* aimSilent: move the light's stage position WITHOUT engagement.
     For hosts whose camera re-derives the pointer's stage position
     every frame (parallax): the visitor has not moved, so nothing is
     engaged, no wander is cancelled, no press is deferred — only the
     follow target tracks the camera. Real pointer events still go
     through pointer() (aim) as everywhere else. */
  function aimSilent(x, y){
    px=x; py=y; tx=x; ty=y;
    if(!seen){ bx=x; by=y; vx=0; vy=0; seen=true; }
    env.emit('seen');
  }
  function attendPoint(x, y, name, opts){    opts=opts||{};
    lastInteract=env.now(); summonsEngage(); sugg=null; clearVolition();
    goal=null; env.emit('goal', null);
    attend={ key:null, groupKey:null, x:x, y:y, name:name||'a point of interest',
      th:env.rand()*6.283, dir:1, prec:env.rand()*6.283, ph:env.rand()*6.283,
      revAt:env.now()+14000+env.rand()*16000, phase:'transit', ackEnd:0,
      anchorFn:opts.anchor||null, onAck:opts.onAck||null,
      ackMin:(opts.ackMin!=null?opts.ackMin:null), ackMax:(opts.ackMax!=null?opts.ackMax:null) };
    flyDest=null; restPos=null; mode='attend';
  }
  function flyToPoint(x, y, name){
    var p={ n:name||'a point of sky', kind:'host', hostId:'point', x:x/env.W()*100, y:y/env.H()*100, _dyn:true, _volition:false, _dwellMin:null, _dwellMax:null, _entry:{ point:function(){ return {x:x, y:y}; } } };
    HOSTP=HOSTP.filter(function(h){ return h.hostId!=='point'; }); HOSTP.push(p);
    clearVolition(); flyToPerch(p, true); return true;
  }
  function startHostWalk(){
    if(!restPerch||restPerch.kind!=='host'||!restPerch._walk) return false;
    var e=restPerch._entry; if(!e||!e.walkRange) return false;
    var rg=e.walkRange(); if(!rg) return false;
    var lo=rg.lo, hi=rg.hi; if(hi-lo<36) return false;
    var BL=bodyLenPx();
    var dir=env.rand()<0.5?-1:1;
    var dist=BL*(1.2+env.rand()*1.4);
    var txw=clamp(bx+dir*dist, lo, hi);
    if(Math.abs(txw-bx)<BL*0.6){ txw=clamp(bx-dir*dist, lo, hi); }
    if(Math.abs(txw-bx)<14) return false;
    walkX=txw; walkEv=0; walkEvT0=0; pushFrom=null; walkPauseUntil=0;
    drawBout();
    walkLast=env.now();
    return true;
  }
  function menuPerchGo(name){ if(!wallAware||!menuPerchLive(name)) return false; var mp=menuPerchObj(name); if(!mp) return false; clearVolition(); flyToPerch(mp,false); return true; }
  function forceMenuRest(n){
    var ds=env.drawer(n); if(!ds||!ds.open) return false; var mp=menuPerchObj(n); if(!mp) return false;
    clearVolition(); attend=null; goal=null; env.emit('goal', null);
    mode='rest'; restPerch=mp; restPos={ x:mp.x/100*env.W(), y:mp.y/100*env.H() }; restName=mp.n;
    bx=restPos.x; by=restPos.y; vx=0; vy=0; gliding=false; catchT=-1;
    restSince=env.now(); restOnBox=false; restSummoned=false; dwellEnd=env.now()+60000;
    chooseRestMode(false);
    flyDest=null; return true;
  }
  function walkState(){
    var g=walkGait(); var ph='idle';
    if(walkX!==null){ ph = env.now()<walkPauseUntil ? 'tasting-pause' : ((env.now()-walkEvT0)/g.stepMs<0.45?'swing':'push'); }
    return { active:walkX!==null, dest:walkX, ev:walkEv, phase:ph, stepMs:g.stepMs,
      boutLeft:boutLeft, boutTurn:+boutTurn.toFixed(4), pauseUntil:walkPauseUntil, legOff:{ FL:+legOff.FL.toFixed(1), FR:+legOff.FR.toFixed(1), RL:+legOff.RL.toFixed(1), RR:+legOff.RR.toFixed(1), BL:+legOff.BL.toFixed(1), BR:+legOff.BR.toFixed(1) },
      roll:+walkRollNow.toFixed(2), bob:+walkBobNow.toFixed(2), gaitLegs:g.legs.slice() };
  }
  function legsState(){
    return { off:{ FL:+legOff.FL.toFixed(1), FR:+legOff.FR.toFixed(1), RL:+legOff.RL.toFixed(1), RR:+legOff.RR.toFixed(1), BL:+legOff.BL.toFixed(1), BR:+legOff.BR.toFixed(1) },
      ev:walkEv, dest:walkX, pause:walkPauseUntil>env.now(), roll:+walkRollNow.toFixed(1) };
  }
  function sentinelState(){
    return { stirs:sentCount, lastText:sentLastText, episodeMs:Math.round(env.now()-sentSince), patienceMs:Math.round(sentPatience), maxDevPx:+sentMaxDev.toFixed(1) };
  }
  function forceTrap(){
    if(mode==='rest'||mode==='attend'||mode==='fly') return false;
    sugg=null; ownThing=true; ownSince=env.now(); lastEngage=env.now()-throttleMs-1000;
    var gxT=clamp(bx+220,60,Math.max(61,env.W()-60)), gyT=clamp(by-180,70,Math.max(71,env.H()-220));
    setGoal(gxT,gyT,'a notion of its own');
    wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false;
    return true;
  }
  function region(name){
    for(var i=0;i<skyGroups.length;i++){ if(skyGroups[i].key===name){ var g=skyGroups[i]; return g.lone?{x:g.lone.fx/100*env.W(),y:g.lone.fy/100*env.H()}:{x1:g.fx1/100*env.W(),y1:g.fy1/100*env.H(),x2:g.fx2/100*env.W(),y2:g.fy2/100*env.H()}; } } return null;
  }
  function starHit(name){
    for(var i=0;i<skyPtsFlat.length;i++){ if(skyPtsFlat[i].name===name) return { x:skyPtsFlat[i].x, y:skyPtsFlat[i].y }; } return null;
  }
  function skyCast(){
    var out=CONST.map(function(c){ return { name:c.name, lx:c.lx, ly:c.ly, stars:c.stars.map(function(s){ return { n:s.n, x:s.x, y:s.y }; }) }; });
    out.push({ name:'(lone)', stars:LONE.map(function(s){ return { n:s.n, x:s.x, y:s.y }; }) });
    return out;
  }
  function callOffMenuFlight(name){
    if(mode==='fly'&&flyDest&&flyDest.perchObj&&flyDest.perchObj.kind==='menu'&&flyDest.perchObj.menu===name){
      flyDest=null; mode='follow';
      if(wanderActive){ wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false; }
      return true;
    }
    return false;
  }
  function depthAvg1500(){
    var sum=0, n=0;
    for(var i=0;i<depthSamples.length;i++){ sum+=depthSamples[i][1]; n++; }
    return { n:n, avg:n?sum/n:beatDepth };
  }
  function takePendingLog(){
    if(pendingLog&&env.now()>pendingLog.t){ var pl=pendingLog; pendingLog=null; return pl; }
    return null;
  }
  function wallState(){
    return { aware:wallAware, menu:lightMenuKey, gate:menuGate, dwellMs:lightMenuKey?Math.round(env.now()-lightMenuSince):0, lifted:surfLift,
      invest:investMenu, walking:walkX!==null, departPending:!!(pushUntil&&env.now()<pushUntil),
      restKind:restPerch?restPerch.kind:null, restMenu:(restPerch&&restPerch.kind==='menu')?restPerch.menu:null };
  }

  /* ============ the release door: a perch retires ============
     Greg's ruling (Dec 7, ~6:46pm), generalised from the menus'
     duty: a page NEVER lets a perch vanish from under the
     animal. When a perch is about to be removed — the field's
     box closing, a card going away, a menu shelving — the host
     warns him first through this door, and completes the removal
     only when the sim says he has departed. The warning is a
     service fact, not a disturbance: perch tenacity does not
     block it and the dwell is not waited out. But the departure
     itself is entirely his: it runs the shared rest-exit, so the
     leg-led push holds him on the perch for PUSH_MS (legs
     extending, the body rising on them) and the takeoff clap
     follows — never a teleport, never a state reset, never a
     startle. (The sim's own closeCard() is the blunt ancestor of
     this door: it flips the mode instantly and lets the host
     discover the leaving afterwards. The index and field-sky
     hosts both grew workarounds on top of it — openSkyCard raised
     for one beat, a goal set and cleared in the same breath. This
     door is what they asked for.)
     retirePerch(ref) answers 'departing' when the animal is on
     the perch, already leaving it under his own power, flying to
     it (the flight is called off, as a menu shelving calls off
     an inbound landing), or mid-summons to its card — and the
     host must wait. It answers 'clear' when he is nowhere near
     it: a no-op, and the host may proceed at once. The wait ends
     on a signal, not a timer: when the push has completed and he
     is airborne off the perch, the sim emits 'perchDeparted'
     with the measured latency, and retireState().departed reads
     true. A host that instead waits a fixed span — the
     laboratory's 480ms — is betting the span outlasts the push;
     this door removes the bet. While a retirement is armed he
     cannot land on that perch again (flights to it are refused);
     once he has departed, the door disarms and the perch, if it
     reopens, is ordinary ground again. The ref may be 'box', a
     perch object (from perches() / perchOptions()), {kind:'menu',
     menu:name}, {kind:'host', hostId:id}, or a perch's name.
     One honest limit: a grounded animal (a no-air world has set
     him down) departs only when the ground itself releases him —
     groundTick owns that leaving — so in such a world the
     departed signal waits for the ground, as it should. */
  var retirePending=null;
  function retireIsBox(ref){ return ref==='box'||(ref!=null&&ref.box===true)||(ref!=null&&ref.kind==='box'); }
  function retireMatchesPerch(ref,p){
    if(!p||ref==null) return false;
    if(typeof ref==='string') return p.n===ref;
    if(ref.kind==='menu') return p.kind==='menu'&&p.menu===ref.menu;
    if(ref.kind==='host'&&ref.hostId) return p.kind==='host'&&p.hostId===ref.hostId;
    if(ref.kind&&ref.kind!=='box') return samePerch(p,ref);
    return p===ref;
  }
  function retireLabel(ref){
    if(retireIsBox(ref)) return 'the box';
    if(ref!=null&&ref.kind==='menu') return menuPerchName(ref.menu);
    if(typeof ref==='string') return ref;
    if(ref!=null&&ref.n) return ref.n;
    if(ref!=null&&ref.kind==='host') return 'a host perch';
    return 'a perch';
  }
  function restingOnRetire(ref){
    if(mode!=='rest') return false;
    if(retireIsBox(ref)) return restOnBox;
    return retireMatchesPerch(ref,restPerch);
  }
  function inboundToRetire(ref){
    if(mode!=='fly'||!flyDest) return false;
    if(retireIsBox(ref)) return !!flyDest.box;
    return retireMatchesPerch(ref,flyDest.perchObj);
  }
  /* mid-push off the perch under his own power: restPerch /
     restOnBox still name the perch being left until he lands
     somewhere, and pushUntil marks the push itself */
  function leavingRetire(ref){
    if(!(pushUntil&&env.now()<pushUntil)) return false;
    if(mode==='rest') return false;
    if(retireIsBox(ref)) return restOnBox;
    return retireMatchesPerch(ref,restPerch);
  }
  function departForRetire(){
    /* the departure itself: the same clearing departMenuPerch
       and exitOwnThing's rest branch perform. The mode change is
       the takeoff; simStep's rest-exit runs the push. lastMode is
       stated plainly because simStep's sample can lag a rest's
       beginning by a frame — the settle flips the mode after the
       sample is taken, and a host may also place a rest directly
       (forceMenuRest) between frames — and a warning that lands
       inside that frame-gap would otherwise lose the push the
       same way. He is leaving a rest; the sample should say so. */
    lastMode='rest';
    if(ownThing){ ownThing=false; ownSince=0; }
    clearVolition();
    walkX=null; walkEvT0=0; pushFrom=null;
    restPerch=null; restOnBox=false; restSummoned=false; restBoxService=false;
    mode='follow';
  }
  function retirePerch(ref){
    if(retirePending&&retirePending.armed&&retirePending.ref===ref) return 'departing';
    var label=retireLabel(ref);
    if(restingOnRetire(ref)){
      retirePending={ ref:ref, label:label, warnedAt:env.now(), departed:false, latencyMs:null, armed:true, pushSeen:false };
      if(retireIsBox(ref)) cardOpen=false;   /* the box is going: lower the sim's own flag silently — no 'cardClose' emit; the host owns its card's closing, on the departed signal */
      departForRetire();
      env.emit('perchRetiring',{ target:label });
      return 'departing';
    }
    if(leavingRetire(ref)){
      /* already going, by his own choice: the host simply waits
         on the same signal. The push is already running, so it
         counts as seen. */
      retirePending={ ref:ref, label:label, warnedAt:env.now(), departed:false, latencyMs:null, armed:true, pushSeen:true };
      if(retireIsBox(ref)) cardOpen=false;
      env.emit('perchRetiring',{ target:label });
      return 'departing';
    }
    if(inboundToRetire(ref)){
      /* never on it, so no push is owed: the departed signal
         follows on the next frame */
      retirePending={ ref:ref, label:label, warnedAt:env.now(), departed:false, latencyMs:null, armed:true, pushSeen:true };
      if(retireIsBox(ref)) cardOpen=false;
      flyDest=null; catchT=-1;
      if(wanderActive){ wanderActive=false; wanderLeg=0; wanderHome=null; wanderHomeBox=false; wanderFromPerch=false; }
      mode='follow';
      env.emit('perchRetiring',{ target:label });
      return 'departing';
    }
    if(retireIsBox(ref)&&mode==='attend'&&cardOpen){
      /* a summons sequence is running toward the box's card:
         end it, as the sim's own closeCard ends it, but through
         the door, so the host still gets its signal */
      retirePending={ ref:ref, label:label, warnedAt:env.now(), departed:false, latencyMs:null, armed:true, pushSeen:true };
      cardOpen=false; attend=null; mode='follow';
      env.emit('perchRetiring',{ target:label });
      return 'departing';
    }
    return 'clear';
  }
  function retireTick(now){
    if(!retirePending||!retirePending.armed) return;
    if(pushUntil){ retirePending.pushSeen=true; return; }   /* the push is running or queued: he is leaving, not yet gone */
    if(mode==='rest'){
      if(restingOnRetire(retirePending.ref)){
        /* he is sitting on the retiring perch again (a landing
           the flight guards did not see — a host placing him,
           say): the perch is still retiring, so he departs
           again, and a fresh push is owed */
        retirePending.pushSeen=false;
        departForRetire();
      } else if(retirePending.pushSeen){
        /* he has landed somewhere else entirely: the departure
           the host was waiting on is long complete */
        retirePending.departed=true;
        retirePending.armed=false;
        retirePending.latencyMs=Math.round(now-retirePending.warnedAt);
        env.emit('perchDeparted',{ target:retirePending.label, latencyMs:retirePending.latencyMs });
      }
      return;
    }
    if(!retirePending.pushSeen) return;   /* the warning landed between frames: the rest-exit has not registered its push yet */
    retirePending.departed=true;
    retirePending.armed=false;
    retirePending.latencyMs=Math.round(now-retirePending.warnedAt);
    env.emit('perchDeparted',{ target:retirePending.label, latencyMs:retirePending.latencyMs });
  }
  function retireState(){
    if(!retirePending) return { pending:false, departed:false, target:null, latencyMs:null, warnedMs:null };
    return { pending:retirePending.armed, departed:retirePending.departed, target:retirePending.label,
      latencyMs:retirePending.latencyMs, warnedMs:Math.round(env.now()-retirePending.warnedAt) };
  }
  /* while a retirement is armed, flights to the retiring perch
     are refused: he cannot land on ground that is leaving */
  function retireBlocksFlightTo(p){
    if(!retirePending||!retirePending.armed) return false;
    if(p&&p.box) return retireIsBox(retirePending.ref);
    return retireMatchesPerch(retirePending.ref,p);
  }
  function retireBlocksBox(){
    return !!(retirePending&&retirePending.armed&&retireIsBox(retirePending.ref));
  }

  /* ===== the genome surface: disposition values, read and written ===== */
  var PARAM_DEFS=['DWELL_MIN','DWELL_MAX','ACK_MIN','ACK_MAX','NORTH_MIN_TRIP','NORTH_TRIGGER',
    'PUSH_MS','SETTLE_T','KP','KI','DEPTH_MIN','DEPTH_MAX','SUGG_RMIN','SUGG_RMAX','SUGG_TTL',
    'LINGER_MS','SENT_PAT_MIN','SENT_PAT_MAX'];
  function getParams(){
    var o={};
    for(var i=0;i<PARAM_DEFS.length;i++) o[PARAM_DEFS[i]]=eval(PARAM_DEFS[i]);
    o.throttleMs=throttleMs;   /* the visitor's dial: reported, never evolved */
    return o;
  }
  function setParams(p){
    for(var i=0;i<PARAM_DEFS.length;i++){ var k=PARAM_DEFS[i];
      if(p&&typeof p[k]==='number'&&isFinite(p[k])) eval(k+'='+p[k]); }
  }

  /* ===== init: the world he wakes in ===== */
  layoutPerches();
  buildRingData();
  setWorld(WORLDS.earth.g, WORLDS.earth.rho, 'earth', WORLDS.earth.name, WORLDS.earth.lesson, false);

  return {
    frame:frame, state:state, renderState:renderState,
    pointer:aim, aimSilent:aimSilent, tap:skyTap, touchStart:touchStart, noteEngage:noteEngage,
    setWorld:setWorld,
    setWorldCustom:function(g,r){ setWorld(g,r,'custom','Custom world',CUSTOM_LESSON,false); },
    setGrav:setGrav, setFlowers:setFlowers, applyProfile:applyProfile,
    setThrottleMs:function(ms){ throttleMs=ms; },
    setThrottle:function(sec){ var v=Math.max(3,Math.min(20,Math.round(sec))); throttleMs=v*1000; return throttleMs; },
    setWanderOn:function(b){ wanderOn=!!b; if(!wanderOn){ exitOwnThing(); cancelWander(); } },
    setWallAware:function(b){ wallAware=!!b; if(!wallAware) menuGate=false; },
    setAbdomen:function(b){ abdomenOn=!!b; }, setLegs:function(b){ legsOn=!!b; },
    engageAge:function(ms){ lastEngage=env.now()-ms; },
    openSkyCard:openSkyCard, closeCard:closeCard, skyInfo:skyInfo,
    nearestSkyPoint:nearestSkyPoint, starDiscR:starDiscR, resolveFigureHit:resolveFigureHit,
    currentHoldKey:currentHoldKey, boxPerch:boxPerch, fmtN:fmtN, glideShare:glideShare,
    skyGroups:function(){ return skyGroups; }, skyPtsFlat:function(){ return skyPtsFlat; },
    constellations:function(){ return CONST; }, loneStars:function(){ return LONE; },
    cometPos:function(){ return COMET_3I_POS; }, skyCast:skyCast, region:region, starHit:starHit,
    rebuildSky:buildSkyData, layoutPerches:layoutPerches, buildRingData:buildRingData,
    perches:function(){ return PERCHES; }, ringFlowers:function(){ return ringFlowers; },
    clearVolition:clearVolition, clearGoal:clearGoal, flyToPerch:flyToPerch, perchByName:perchByName, perchPoint:perchPoint,
    setHostPerches:setHostPerches, attendPoint:attendPoint, flyToPoint:flyToPoint,
    flyToBox:startFlight, suggest:plantSuggestion, goalTo:setGoal, startHostWalk:startHostWalk,
    depthAvg1500:depthAvg1500, takePendingLog:takePendingLog,
    perchOptions:perchOptions, restName:function(){ return restName; }, goal:function(){ return goal; },
    menuPerchGo:menuPerchGo, menuPerchPoint:menuPerchObj, menuHeld:menuHeld,
    flyingToMenu:flyingToMenu, callOffMenuFlight:callOffMenuFlight,
    animalOnDrawer:animalOnDrawer, departMenuPerch:departMenuPerch,
    retirePerch:retirePerch, retireState:retireState,
    startMenuWalk:startMenuWalk, forceMenuRest:forceMenuRest,
    walkState:walkState, legsState:legsState, wallState:wallState,
    sentinelState:sentinelState, forceTrap:forceTrap,
    place:place, onResize:onResize, setHover:function(k){ hoverKey=k; },
    getParams:getParams, setParams:setParams,
    WORLDS:WORLDS, SPECIES:SPECIES, CUSTOM_LESSON:CUSTOM_LESSON
  };
}
if(typeof module!=='undefined'&&module.exports) module.exports={ createButterflySim:createButterflySim };
