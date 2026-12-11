/* ═══════════════════════════════════════════════
   Sudoku Zen — sudoku.js
   Full puzzle generator, solver, UI, sound
═══════════════════════════════════════════════ */

"use strict";

// ─── Audio ────────────────────────────────────────────────────────────────────
let soundOn = true;
let audioCtx = null;

function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(freq, type, duration, vol = 0.12, delay = 0) {
  if (!soundOn) return;
  try {
    const ctx  = getCtx();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  } catch(e) {}
}

const SFX = {
  place()   { playTone(660, "sine", 0.08, 0.1); },
  error()   { playTone(180, "sawtooth", 0.18, 0.12); playTone(140, "sawtooth", 0.14, 0.1, 0.15); },
  hint()    { [0,0.1,0.2].forEach((d,i) => playTone([440,554,659][i], "triangle", 0.12, 0.13, d)); },
  erase()   { playTone(320, "triangle", 0.06, 0.08); },
  note()    { playTone(880, "sine", 0.05, 0.07); },
  select()  { playTone(500, "sine", 0.04, 0.07); },
  start()   { [0,0.1,0.2,0.32].forEach((d,i) => playTone([330,440,550,660][i], "triangle", 0.15, 0.15, d)); },
  complete(){ [0,0.1,0.2,0.3,0.42,0.55].forEach((d,i) => playTone([523,659,784,880,1047,1319][i], "sine", 0.22, 0.17, d)); },
  fail()    { playTone(220,"sawtooth",0.25,0.13); playTone(180,"sawtooth",0.3,0.12,0.22); },
};

// ─── Sudoku Generator / Solver ────────────────────────────────────────────────


function isValid(grid, row, col, num) {
  for (let i = 0; i < 9; i++) {
    if (grid[row][i] === num) return false;
    if (grid[i][col] === num) return false;
  }
  const br = Math.floor(row/3)*3, bc = Math.floor(col/3)*3;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      if (grid[br+r][bc+c] === num) return false;
  return true;
}


const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const CELLS = Array.from({ length: 81 }, (_, index) => index);
const rowOf = index => Math.floor(index / 9);
const colOf = index => index % 9;
const boxOf = index => Math.floor(rowOf(index) / 3) * 3 + Math.floor(colOf(index) / 3);
const UNITS = [rowOf, colOf, boxOf].flatMap(group =>
  DIGITS.map((_, index) => CELLS.filter(cell => group(cell) === index)));
const TECHNIQUES = {
  naked: "Naked single",
  hidden: "Hidden single",
  locked: "Locked candidates",
};

function findStep(board) {
  const candidates = CELLS.map(index => board[rowOf(index)][colOf(index)] ? [] :
    DIGITS.filter(num => isValid(board, rowOf(index), colOf(index), num)));
  const eliminations = [];
  while (true) {
    const setup = eliminations.join(" ");
    const single = candidates.findIndex(list => list.length === 1);
    if (single !== -1) return {
      index: single, num: candidates[single][0], type: "naked",
      area: UNITS[18 + boxOf(single)], setup,
      explanation: "Only one digit fits this cell after checking its row, column, and box.",
    };
    for (const [unitIndex, area] of UNITS.entries()) {
      for (const num of DIGITS) {
        const places = area.filter(index => candidates[index].includes(num));
        if (places.length !== 1) continue;
        const unit = unitIndex < 9 ? "row" : unitIndex < 18 ? "column" : "box";
        return {
          index: places[0], num, type: "hidden", area, setup,
          explanation: `Only this cell can contain ${num} in the highlighted ${unit}.`,
        };
      }
    }
    let changed = false;
    for (const [box, area] of UNITS.slice(18).entries()) {
      for (const num of DIGITS) {
        const places = area.filter(index => candidates[index].includes(num));
        if (places.length < 2) continue;
        for (const [offset, group, name] of [[0, rowOf, "row"], [9, colOf, "column"]]) {
          const line = group(places[0]);
          if (!places.every(index => group(index) === line)) continue;
          for (const index of UNITS[offset + line]) {
            if (boxOf(index) === box || !candidates[index].includes(num)) continue;
            candidates[index] = candidates[index].filter(value => value !== num);
            changed = true;
          }
          if (changed) {
            eliminations.push(`In box ${box + 1}, every candidate for ${num} is in ${name} ${line + 1}, so remove ${num} from that ${name} outside the box.`);
            break;
          }
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (!changed) return null;
  }
}

function analyzePuzzle(puzzle) {
  const board = puzzle.map(row => [...row]);
  let level = 0;
  const examples = {};
  while (board.some(row => row.includes(0))) {
    const step = findStep(board);
    if (!step) return null;
    const technique = step.setup ? "locked" : step.type;
    if (!examples[technique]) {
      examples[technique] = { board: board.map(row => [...row]), step: { ...step, technique } };
    }
    level = Math.max(level, step.setup ? 2 : step.type === "hidden" ? 1 : 0);
    board[rowOf(step.index)][colOf(step.index)] = step.num;
  }
  return { level, examples };
}

// Unique puzzles grouped by the hardest logic technique required.
const PUZZLES = [
  [
    [
      "050000006042300957030000108010900572009000000325401080500708200080210740270650090",
      "857192436142386957936547128418963572769825314325471689594738261683219745271654893"
    ],
    [
      "974006358060057240005940007609001034000500000850000090090074025012003006487000000",
      "974216358168357249235948167629781534741539682853462791396174825512893476487625913"
    ],
    [
      "030004007000001829180005040000076000400000008015208030900807350753000000060030070",
      "236984517574361829189725643328476195497153268615298734942817356753642981861539472"
    ],
    [
      "350069070008007506000000289700600018000035702060780950120000803600324090000908007",
      "352869471918247536476153289745692318891435762263781954129576843687324195534918627"
    ],
    [
      "940001002007062800100000005000200000205108400000070006008709000750603940003804700",
      "946581372537962814182347695874236159265198437319475286428719563751623948693854721"
    ],
    [
      "402036085000000036760080214030500007007314062206000000090028371001007040000103020",
      "412736985589241736763985214138562497957314862246879153695428371321697548874153629"
    ],
    [
      "500004178001000536000000009100096780270400065906200014010009603064810200092040000",
      "529364178481972536637158429143596782278431965956287314815729643364815297792643851"
    ],
    [
      "900008437050006000000000006015907000000000075098065102000000394420800000031070508",
      "962518437854736219173294856215947683346182975798365142587621394429853761631479528"
    ],
    [
      "000093700006070100007002009003200815901306200040751006600120304004908501029500000",
      "418693752296475183537812469763249815951386247842751936685127394374968521129534678"
    ],
    [
      "060904052007000100030720040000200070002409003074513060006090000000805000000102095",
      "861934752427658139539721846315286974682479513974513268256397481193845627748162395"
    ],
    [
      "005020000020450070700300250000500706406080510080063902900600007100030405054071398",
      "845927631321456879769318254213594786496782513587163942938645127172839465654271398"
    ],
    [
      "605021930000400706020800105000083250002000079016072400900547810280000090701000300",
      "645721938198435726327869145479683251832154679516972483963547812284316597751298364"
    ],
    [
      "000408001004005020002607080001000400908201057607504190400102030173056040006300005",
      "369428571784915623512637984251793468948261357637584192495172836173856249826349715"
    ],
    [
      "000000000260049071804200003083100529400002030010900060109000000050008906600501000",
      "931876452265349871874215693783164529496752138512983764149637285357428916628591347"
    ],
    [
      "518004076396510000400060519000091082124000605000450000007040803205080700000070900",
      "518924376396517248472863519753691482124738695689452137967145823245389761831276954"
    ],
    [
      "201000090094520000786410000003890001009005070025073009040961200608200904900300060",
      "251738496394526187786419523473892651869145372125673849547961238638257914912384765"
    ],
    [
      "000576902100000700500900000401007093800000001009130570700800160603705000040600000",
      "384576912196324785572981436451267893837459621269138574725843169613795248948612357"
    ],
    [
      "080030016003815400070609832590700600007000000806050001052086300000070160031590700",
      "489237516263815497175649832594721683317968254826453971752186349948372165631594728"
    ],
    [
      "050869400000050076900002080070201340010004768803070002300000050061005030504398010",
      "157869423482153976936742581679281345215934768843576192398617254761425839524398617"
    ],
    [
      "650980000980003061020000300490005273208000050007492800860004130002600905040020080",
      "653981724984273561721546398496815273218367459537492816869754132172638945345129687"
    ]
  ],
  [
    [
      "000100970800006400036000812092004001700001009000000765070050038040000507000020094",
      "425183976817296453936745812692574381753861249184932765271459638349618527568327194"
    ],
    [
      "130070800000032790006090503027000108645700009010003004002008000001007380060000000",
      "139576842584132796276894513327469158645781239918253674752348961491627385863915427"
    ],
    [
      "000000300000210597000380140000090200600700059008063000900802700040000080000070003",
      "127945368384216597569387142475198236613724859298563471936852714742631985851479623"
    ],
    [
      "600000024730000860000060000000910705000506000090470000107690000900003040060020090",
      "618357924735249861429861573846912735271536489593478216187694352952183647364725198"
    ],
    [
      "107008000300000005050000709000064001800023050431500000000800000509040007002910000",
      "197458623364297815258631749925764381876123954431589276613875492589342167742916538"
    ],
    [
      "920030048080900000001000070745020600090064100030000700300010002259040006014003000",
      "927136548483975261561482973745321689892764135136598724378619452259847316614253897"
    ],
    [
      "200003000000510006503000200000008709080209000300005840400097020897000400000000600",
      "261473985948512376573986214625148739784239561319765842456397128897621453132854697"
    ],
    [
      "090206000025400098010700006000507003571004600203000050000000000400079035950080004",
      "798256341625413798314798526869527413571934682243861957132645879486179235957382164"
    ],
    [
      "800000670005002400009100000058000000090060000000004300080050100040670205503200804",
      "814539672635782419729146583458317926392865741167924358286453197941678235573291864"
    ],
    [
      "005000000000250004000001203039728046000040089050000170042000691078900435501630028",
      "425863917713259864986471253139728546267145389854396172342587691678912435591634728"
    ],
    [
      "937050460004290038006000010000010000010072006760900080600304850000000000200700640",
      "937158462154296738826437915589613274413872596762945381671324859348569127295781643"
    ],
    [
      "380501000000004000001038020090000015530080000010009000720000169004000207000200030",
      "386521794275694381941738526498372615537186942612459873723845169864913257159267438"
    ],
    [
      "700000104005100000008020657083000976506000000020003805000650701000902580000800009",
      "792586134365147298148329657483215976576498312921763845839654721614972583257831469"
    ],
    [
      "030050900904030000050000000040012000000890500007000200862500000409000051010980040",
      "731458926984236175256179438548712369623894517197365284862541793479623851315987642"
    ],
    [
      "000067080020800000800005090000900040000003056503010729000501970040206308009008200",
      "951367482627849531834125697176952843492783156583614729268531974745296318319478265"
    ],
    [
      "020000805504098000030450002000810060080000930065004218300085000250700081800123450",
      "927361845514298673638457192493812567182576934765934218341685729256749381879123456"
    ],
    [
      "608074000004000010900060005085200140100045000000030650070400300530907000400003502",
      "618574239354829716927361485785296143163745928249138657876452391532917864491683572"
    ],
    [
      "020009000956080000000201007030007051082300700500800004000000010005004300300000906",
      "127649583956783142843251697639427851482315769571896234768932415295164378314578926"
    ],
    [
      "200004009040009156309000000000086020720300000096042080030000010500610008080905003",
      "215864739847239156369157842453786921728391564196542387932478615574613298681925473"
    ],
    [
      "602010089070040000008000000250000000000002030069035100000000006500906400706320005",
      "642517389975843261138269754253481697417692538869735142324158976581976423796324815"
    ]
  ],
  [
    [
      "035400208600002500002090463009010037000070095078906100400020080120040056006103020",
      "935467218614382579782591463249815637361274895578936142457629381123748956896153724"
    ],
    [
      "002010000090004800600500019014306000306072400728040030501007000000000000409005620",
      "872619354195734862643528719914356278356872491728941536581267943267493185439185627"
    ],
    [
      "005600002301000900600008004054800060028407000700050008007000030200000100030001005",
      "495673812381524976672918354954832761128467593763159248517286439246395187839741625"
    ],
    [
      "000462007290103000000000000080000970430900200500807100800000050045000000000705012",
      "158462397296173548374598621681254973437916285529837164812349756745621839963785412"
    ],
    [
      "054000007800004900900010500070200010501390000006105300000500032000000050000030069",
      "654923187817654923932817546379248615581396274426175398798561432263489751145732869"
    ],
    [
      "100097005000000094405080702200050063030000000000000040701004009020900000900071008",
      "182497635376512894495683712247158963539746281618329547751864329824935176963271458"
    ],
    [
      "029010040000040000043000085050180007860009000031005800000000100007300029310090478",
      "529813746678542931143967285952184367864739512731625894296478153487351629315296478"
    ],
    [
      "610850002000306100000012040500000800700000010108400060800004090007000000429000070",
      "614859732275346189983712546596137824742968315138425967851674293367291458429583671"
    ],
    [
      "000000050000860900050000071004600030069003405230100000000007008905000000006038504",
      "498371256721865943653942871514689732869723415237154689342597168985416327176238594"
    ],
    [
      "009070060020006370700031200000000800854700009902000000500800103000040700010600000",
      "389274561125986374746531298631495827854712639972368415567829143298143756413657982"
    ],
    [
      "020050008004000506000008420200003040090000000400509803000130900005290030000076000",
      "621457398834912576579368421256783149398641752417529863762135984185294637943876215"
    ],
    [
      "600001530050070009074300000002010090000008010090502000007103000000007306006900008",
      "629481537351276489874359621562714893743698215198532764487163952915827346236945178"
    ],
    [
      "000000005065030208420000063000000080054900000080016000600080007000607094000094002",
      "837269145965431278421875963296743581154928736783516429649182357312657894578394612"
    ],
    [
      "480700002000400008020098001000300000170062000000170009600050087804037000000000400",
      "485716932961423578723598641258349716179862354346175829632954187814637295597281463"
    ],
    [
      "040080006890000103000000800000300400480005607607048000000050020061000900000910005",
      "743581296896472153215639874159367482482195637637248519974856321561723948328914765"
    ],
    [
      "046231050000008000108070000064800002002000004070002030000090026000600900000700103",
      "946231857257948361138576249364859712812367594579412638783195426421683975695724183"
    ],
    [
      "010006020009307080807020000000030047000209510002008006701062054004590000200070000",
      "513486729429317685867925431958631247376249518142758396731862954684593172295174863"
    ],
    [
      "006807002008602003710340009000206900000000004000000730090078020503401697000000005",
      "936817542458692173712345869147236958365789214829154736694578321583421697271963485"
    ],
    [
      "602053070009700002008020900073090100506004709000200030920507000000000500000480017",
      "642953871159748362738126954273695148516834729894271635921567483487312596365489217"
    ],
    [
      "000000209370020000000100050901806000000000900006204080002040005004652090700000402",
      "165438279378529641249167358921876534487315926536294187692743815814652793753981462"
    ]
  ]
];
const S = {
  setting:  document.getElementById("screen-setting"),
  start:    document.getElementById("screen-start"),
  game:     document.getElementById("screen-game"),
  end:      document.getElementById("screen-end"),
};

const E = {
  diffTabs:   document.querySelectorAll(".diff-tab"),
  btnStart:   document.getElementById("btn-start"),
  btnSoundS:  document.getElementById("btn-sound-start"),
  miniDemo:   document.getElementById("mini-demo"),

  board:      document.getElementById("sudoku-board"),
  hdrDiff:    document.getElementById("hdr-diff"),
  hdrTimer:   document.getElementById("hdr-timer"),
  hdrMistakes:document.getElementById("hdr-mistakes"),
  btnBack:    document.getElementById("btn-back"),
  btnNotes:   document.getElementById("btn-notes"),
  btnErase:   document.getElementById("btn-erase"),
  btnHintG:   document.getElementById("btn-hint-game"),
  btnUndo:    document.getElementById("btn-undo"),
  hintCount:  document.getElementById("hint-count"),
  numpad:     document.getElementById("numpad"),
  progressFill: document.getElementById("progress-fill"),
  progressLbl:  document.getElementById("progress-label"),

  endBadge:   document.getElementById("end-badge"),
  endHeading: document.getElementById("end-heading"),
  endSub:     document.getElementById("end-sub"),
  esTime:     document.getElementById("es-time"),
  esMistakes: document.getElementById("es-mistakes"),
  esHints:    document.getElementById("es-hints"),
  esStars:    document.getElementById("es-stars"),
  endMsg:     document.getElementById("end-msg"),
  btnNewPuzzle:document.getElementById("btn-new-puzzle"),
  btnMenuEnd: document.getElementById("btn-menu-end"),
  inkSplash:  document.getElementById("ink-splash"),
  btnPause:   document.getElementById("btn-pause"),
  btnResume:  document.getElementById("btn-resume"),
  pauseOverlay:document.getElementById("pause-overlay"),
};

// ─── Screen Management ────────────────────────────────────────────────────────
function showScreen(name) {
  for (const [key, screen] of Object.entries(S)) {
    screen.inert = key !== name;
    screen.classList.toggle("active", key === name);
  }
}

// ─── Mini Demo Grid (start screen) ───────────────────────────────────────────
const DEMO = [
  5,3,0, 0,7,0, 0,0,0,
  6,0,0, 1,9,5, 0,0,0,
  0,9,8, 0,0,0, 0,6,0,
  8,0,0, 0,6,0, 0,0,3,
  4,0,0, 8,0,3, 0,0,1,
  7,0,0, 0,2,0, 0,0,6,
  0,6,0, 0,0,0, 2,8,0,
  0,0,0, 4,1,9, 0,0,5,
  0,0,0, 0,8,0, 0,7,9,
];

function buildMiniDemo() {
  E.miniDemo.innerHTML = "";
  DEMO.forEach((v, i) => {
    const row = Math.floor(i/9), col = i%9;
    const cell = document.createElement("div");
    cell.className = "mgd-cell" + (v ? " given" : "");
    if (col === 2 || col === 5) cell.classList.add("box-r");
    if (row === 2 || row === 5) cell.classList.add("box-b");
    cell.textContent = v || "";
    E.miniDemo.appendChild(cell);
  });
}

// ─── Board Rendering ──────────────────────────────────────────────────────────

let cellEls = [];

function buildBoard() {
  E.board.innerHTML = "";
  cellEls = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "s-cell";
      if (col === 2 || col === 5) cell.classList.add("br");
      if (row === 2 || row === 5) cell.classList.add("bb");
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.addEventListener("click", () => onCellClick(row, col));
      E.board.appendChild(cell);
      cellEls.push(cell);
    }
  }
  renderBoard();
}

function cellEl(row, col) { return cellEls[row*9+col]; }

function renderBoard() {
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      renderCell(row, col);
    }
  }
  updateProgress();
  updateNumpadExhaustion();
  E.hdrMistakes.textContent = G.mode === "classic" ? `${G.mistakes} / ${MAX_MISTAKES}` : G.mistakes;
  E.btnNotes.classList.toggle("active-tool", G.noteMode && !highlightMode);
  E.btnNotes.setAttribute("aria-pressed", G.noteMode && !highlightMode);
  E.btnUndo.disabled = !G.history.length;
  E.hintCount.textContent = G.mode === "classic" ? `(${MAX_HINTS - G.hintsUsed})` : "";
  E.btnHintG.disabled = Boolean(hint) || (G.mode === "classic" && G.hintsUsed >= MAX_HINTS);
  byId("btn-explain").hidden = !hint || hint.explained;
  byId("btn-reveal").hidden = !hint?.explained;
  byId("btn-practice-hint").hidden = !hint?.explained || !hint.type || G.kind === "practice";
}

function renderCell(row, col) {
  const el    = cellEl(row, col);
  const val   = G.board[row][col];
  const given = G.given[row][col];
  const notes = G.notes[row][col];
  const sel = G.selected;
  const index = row * 9 + col;
  el.tabIndex = sel.row === row && sel.col === col ? 0 : -1;
  el.setAttribute("aria-label", [
    `Row ${row + 1}, column ${col + 1}`,
    val ? `${val}${given ? ", given" : ""}` : "empty",
    notes.size ? `notes ${[...notes].sort().join(", ")}` : "",
  ].filter(Boolean).join(", "));

  // Classes
  el.className = "s-cell";
  if (col === 2 || col === 5) el.classList.add("br");
  if (row === 2 || row === 5) el.classList.add("bb");
  if (given) el.classList.add("given");

  // Highlight
  if (sel) {
    const [sr, sc] = [sel.row, sel.col];
    if (row === sr && col === sc) {
      el.classList.add("selected");
    } else if (row === sr || col === sc ||
               (Math.floor(row/3)===Math.floor(sr/3) && Math.floor(col/3)===Math.floor(sc/3))) {
      el.classList.add("highlight");
    }
  }
  const match = highlightMode ? highlightedDigit : G.board[sel.row][sel.col];
  if (match && val === match) el.classList.add("same-num");

  if (hint?.area.includes(index)) el.classList.add("hint-area");
  if ((hint?.explained || hint?.practice) && hint.index === index) el.classList.add("hint-target");
  if (marked.includes(index)) el.classList.add("checked-error");
  if (flash?.row === row && flash.col === col) {
    el.classList.add("error");
    el.textContent = flash.num;
    return;
  }

  // Content
  if (val !== 0) {
    el.innerHTML = "";
    el.textContent = val;
    if (!given) el.classList.add("user-filled");
  } else if (notes.size > 0) {
    // Render notes
    el.innerHTML = "";
    const ng = document.createElement("span");
    ng.className = "notes-grid";
    for (let n = 1; n <= 9; n++) {
      const nd = document.createElement("span");
      nd.className = "note-digit";
      nd.textContent = notes.has(n) ? n : "";
      if (n === match && notes.has(n)) nd.classList.add("note-match");
      ng.appendChild(nd);
    }
    el.appendChild(ng);
  } else {
    el.innerHTML = "";
    el.textContent = "";
  }
}

function highlightAll() {
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      renderCell(r, c);
}


function clearNotesForPlacement(row, col, num) {
  const br = Math.floor(row/3)*3, bc = Math.floor(col/3)*3;
  for (let i = 0; i < 9; i++) {
    G.notes[row][i].delete(num);
    G.notes[i][col].delete(num);
  }
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      G.notes[br+r][bc+c].delete(num);
}

function isBoardComplete() {
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      if (G.board[r][c] !== G.solution[r][c]) return false;
  return true;
}


function updateNumpadExhaustion() {
  for (let n = 1; n <= 9; n++) {
    let count = 0;
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (G.board[r][c] === n) count++;
    const btn = E.numpad.querySelector(`[data-num="${n}"]`);
    btn.classList.toggle("exhausted", count >= 9);
  }
}

// ─── Progress ────────────────────────────────────────────────────────────────
function updateProgress() {
  const filled = G.board.flat().filter(Boolean).length;
  const pct = (filled / 81) * 100;
  E.progressFill.style.width = `${pct}%`;
  E.progressLbl.textContent  = `${filled} / 81`;
}


function formatTime(sec) {
  const m = String(Math.floor(sec/60)).padStart(2,"0");
  const s = String(sec%60).padStart(2,"0");
  return `${m}:${s}`;
}


function calcStars(won, mistakes, hints, sec, diff) {
  if (!won) return 0;
  let s = 3;
  if (mistakes > 0) s--;
  if (hints > 0)    s--;
  // Time bonus — forgive more on hard
  const timeLimits = { easy: 300, medium: 600, hard: 1200 };
  if (sec > timeLimits[diff] && s === 3) s = 2;
  return Math.max(1, s);
}


function spawnInkSplash() {
  E.inkSplash.innerHTML = "";
  const colors = ["#2d6a4f","#52b788","#b7e4c7","#c9820a","#8b5cf6","#b5451b"];
  const cx = window.innerWidth/2, cy = window.innerHeight/2;
  for (let i = 0; i < 40; i++) {
    const dot = document.createElement("div");
    dot.className = "ink-dot";
    const size = 6 + Math.random()*18;
    const angle = Math.random()*Math.PI*2;
    const dist  = 80 + Math.random()*280;
    dot.style.cssText = `
      width:${size}px; height:${size}px;
      left:${cx}px; top:${cy}px;
      background:${colors[Math.floor(Math.random()*colors.length)]};
      --tx:${Math.cos(angle)*dist}px;
      --ty:${Math.sin(angle)*dist}px;
      animation-duration:${0.6+Math.random()*0.8}s;
      animation-delay:${Math.random()*0.3}s;
    `;
    E.inkSplash.appendChild(dot);
  }
  setTimeout(() => { E.inkSplash.innerHTML = ""; }, 2000);
}


const byId = id => document.getElementById(id);
const mode = byId("mode");
const feedback = byId("feedback");
const theme = byId("theme");
const status = byId("game-status");
const dialog = byId("menu-dialog");
const dialogContent = byId("dialog-content");
const darkPreference = window.matchMedia("(prefers-color-scheme: dark)");
const DIFFICULTIES = ["easy", "medium", "hard"];
const MAX_MISTAKES = 3;
const MAX_HINTS = 3;
const STORAGE_KEY = "sudoku-zen-v2";
let G;
let paused = false;
let timer;
let startedAt;
let selectedDiff = "easy";
let hint;
let marked = [];
let highlightMode = false;
let highlightedDigit = 0;
let flash;
let returnSave;
let data = { saves: {}, attempts: [], settings: {} };
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (stored?.saves && Array.isArray(stored.attempts) && stored.settings) data = stored;
} catch {}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    byId("menu-status").textContent = "Browser storage is unavailable. Changes may be lost when you close this tab.";
  }
}

function save() {
  if (!G || G.kind === "practice") return;
  data.saves[G.id] = { ...G, elapsed: elapsed(), updatedAt: Date.now(),
    notes: G.notes.map(row => row.map(note => [...note])) };
  persist();
}

function latestSave() {
  return Object.values(data.saves).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

function applySettings() {
  document.documentElement.dataset.theme = theme.value === "system" ?
    (darkPreference.matches ? "dark" : "light") : theme.value;
  E.btnSoundS.textContent = soundOn ? "🔊 Sound On" : "🔇 Sound Off";
  E.btnSoundS.setAttribute("aria-pressed", soundOn);
}

function storeSettings() {
  data.settings = { mode: mode.value, feedback: feedback.value, theme: theme.value, soundOn };
  applySettings();
  persist();
}

mode.value = data.settings.mode || "classic";
feedback.value = data.settings.feedback || "manual";
theme.value = data.settings.theme || "system";
soundOn = data.settings.soundOn ?? true;
applySettings();
[mode, feedback, theme].forEach(control => control.addEventListener("change", storeSettings));
darkPreference.addEventListener("change", applySettings);
E.btnSoundS.addEventListener("click", () => { soundOn = !soundOn; storeSettings(); });

function menu() {
  byId("btn-continue").hidden = !latestSave();
  showScreen("start");
}

function gridFromString(line) {
  return DIGITS.map((_, row) => Array.from(line.slice(row * 9, row * 9 + 9), Number));
}

function seededRandom(key) {
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function puzzleFor(diff, random = Math.random) {
  const pool = PUZZLES[DIFFICULTIES.indexOf(diff)];
  const template = pool[Math.floor(random() * pool.length)];
  const digits = [0, ...DIGITS];
  for (let index = 9; index > 1; index--) {
    const swap = 1 + Math.floor(random() * index);
    [digits[index], digits[swap]] = [digits[swap], digits[index]];
  }
  const flipRows = random() < 0.5;
  const flipCols = random() < 0.5;
  const transpose = random() < 0.5;
  return template.map(line => gridFromString(CELLS.map(index => {
    const row = flipRows ? 8 - rowOf(index) : rowOf(index);
    const col = flipCols ? 8 - colOf(index) : colOf(index);
    return digits[line[transpose ? col * 9 + row : row * 9 + col]];
  }).join("")));
}

function openGame(game) {
  G = game;
  highlightMode = false;
  highlightedDigit = 0;
  renderHighlightControls();
  paused = false;
  hint = null;
  marked = [];
  flash = null;
  status.textContent = G.kind === "practice" ? practicePrompt(G.exercise.technique) : "";
  E.pauseOverlay.classList.add("hidden");
  document.querySelector(".game-main").inert = false;
  E.btnPause.textContent = "⏸";
  E.btnPause.title = "Pause game";
  E.hdrDiff.textContent = G.kind === "practice" ? TECHNIQUES[G.exercise.technique] :
    `${G.date ? "Daily · " : ""}${G.diff[0].toUpperCase() + G.diff.slice(1)} · ${G.mode === "zen" ? "Zen" : "Classic"}`;
  E.hdrTimer.parentElement.hidden = G.mode === "zen";
  E.hdrMistakes.parentElement.hidden = G.kind === "practice";
  byId("btn-check").hidden = G.feedback !== "manual" || G.kind === "practice";
  buildBoard();
  showScreen("game");
  focusCell();
  startClock();
  save();
}

function createGame(kind, diff, date, exercise, example) {
  const [puzzle, solution] = example || puzzleFor(diff, date ? seededRandom(date) : Math.random);
  const gameMode = kind === "practice" ? "zen" : mode.value;
  openGame({
    id: date ? `daily-${date}` : `puzzle-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    kind, diff, date, exercise, mode: gameMode,
    feedback: gameMode === "classic" ? "instant" : feedback.value,
    puzzle, solution, board: puzzle.map(row => [...row]),
    given: puzzle.map(row => row.map(Boolean)),
    notes: puzzle.map(row => row.map(() => new Set())),
    selected: { row: 4, col: 4 }, noteMode: false,
    mistakes: 0, hintsUsed: 0, history: [], elapsed: 0, checked: [],
  });
  SFX.start();
}

function restore(stored) {
  openGame({ ...structuredClone(stored), notes: stored.notes.map(row => row.map(list => new Set(list))) });
}

function elapsed() {
  return G.elapsed + (startedAt === undefined ? 0 : Date.now() - startedAt);
}

function startClock() {
  startedAt = Date.now();
  const update = () => {
    E.hdrTimer.textContent = formatTime(Math.floor(elapsed() / 1000));
  };
  update();
  timer = setInterval(update, 250);
}

function stopClock() {
  G.elapsed = elapsed();
  startedAt = undefined;
  clearInterval(timer);
}

function focusCell() {
  cellEl(G.selected.row, G.selected.col).focus({ preventScroll: true });
}

function onCellClick(row, col) {
  if (paused) return;
  G.selected = { row, col };
  highlightAll();
  focusCell();
  SFX.select();
}

function canPlay() {
  return !paused && S.game.classList.contains("active");
}

function snapshot() {
  G.history.push({
    board: G.board.map(row => [...row]),
    notes: G.notes.map(row => row.map(note => [...note])),
    selected: { ...G.selected },
  });
}

function clearHint(message = "") {
  hint = null;
  marked = [];
  status.textContent = message;
}

function refresh() {
  renderBoard();
  save();
}

function showError(row, col, num) {
  const entry = { row, col, num };
  flash = entry;
  renderCell(row, col);
  setTimeout(() => {
    if (flash !== entry) return;
    flash = null;
    renderCell(row, col);
  }, 650);
}

function onNumInput(num) {
  if (!canPlay()) return;
  if (highlightMode) {
    highlightedDigit = highlightedDigit === num ? 0 : num;
    renderHighlightControls();
    highlightAll();
    return;
  }
  const { row, col } = G.selected;
  if (G.given[row][col]) return;
  if (G.noteMode) {
    if (G.board[row][col]) return;
    snapshot();
    const note = G.notes[row][col];
    if (note.has(num)) note.delete(num);
    else note.add(num);
    SFX.note();
    refresh();
    return;
  }
  if (G.board[row][col] === num) {
    erase();
    return;
  }
  if (G.kind === "practice") {
    if (row * 9 + col !== G.exercise.index || num !== G.exercise.num) {
      status.textContent = `Try again. ${practicePrompt(G.exercise.technique)}`;
      showError(row, col, num);
      SFX.error();
      return;
    }
    place(row, col, num);
    return;
  }
  if (G.feedback === "instant" && num !== G.solution[row][col]) {
    G.mistakes++;
    SFX.error();
    clearHint("That digit does not fit here.");
    renderBoard();
    showError(row, col, num);
    if (G.mode === "classic" && G.mistakes >= MAX_MISTAKES) finish(false);
    else save();
    return;
  }
  place(row, col, num);
}

function place(row, col, num) {
  snapshot();
  flash = null;
  clearHint();
  G.board[row][col] = num;
  G.checked = G.checked.filter(index => index !== row * 9 + col);
  G.notes[row][col].clear();
  if (num === G.solution[row][col]) clearNotesForPlacement(row, col, num);
  SFX.place();
  if (G.kind === "practice" || isBoardComplete()) finish(true);
  else refresh();
}

function erase() {
  if (!canPlay()) return;
  const { row, col } = G.selected;
  if (G.given[row][col] || (!G.board[row][col] && !G.notes[row][col].size)) return;
  snapshot();
  flash = null;
  clearHint();
  G.board[row][col] = 0;
  G.checked = G.checked.filter(index => index !== row * 9 + col);
  G.notes[row][col].clear();
  SFX.erase();
  refresh();
}

function undo() {
  if (!canPlay() || !G.history.length) return;
  const previous = G.history.pop();
  G.board = previous.board;
  G.notes = previous.notes.map(row => row.map(list => new Set(list)));
  G.selected = previous.selected;
  G.checked = [];
  flash = null;
  clearHint("Last change undone.");
  SFX.erase();
  refresh();
}

function wrongCells() {
  return CELLS.filter(index => {
    const row = rowOf(index), col = colOf(index);
    return G.board[row][col] && G.board[row][col] !== G.solution[row][col];
  });
}

byId("btn-check").addEventListener("click", () => {
  if (!canPlay()) return;
  marked = wrongCells();
  const newMistakes = marked.filter(index => !G.checked.includes(index));
  G.mistakes += newMistakes.length;
  G.checked = marked;
  hint = null;
  status.textContent = marked.length ? `${marked.length} incorrect ${marked.length === 1 ? "entry" : "entries"} highlighted.` : "All entries are correct so far.";
  refresh();
});

function showHint() {
  if (!canPlay() || hint || (G.mode === "classic" && G.hintsUsed >= MAX_HINTS)) return;
  marked = wrongCells();
  if (marked.length) {
    status.textContent = "Review the highlighted entries before asking for a solving hint.";
    renderBoard();
    return;
  }
  hint = G.exercise || findStep(G.board);
  if (!hint) {
    const index = CELLS.find(cell => !G.board[rowOf(cell)][colOf(cell)]);
    if (index === undefined) return;
    hint = { index, area: UNITS[18 + boxOf(index)], num: G.solution[rowOf(index)][colOf(index)],
      explanation: "The hint engine could not find a step using the techniques it supports." };
  }
  hint = { ...hint, explained: false };
  if (G.kind !== "practice") G.hintsUsed++;
  status.textContent = "Look for a move in the highlighted area.";
  SFX.hint();
  refresh();
}

E.btnHintG.addEventListener("click", showHint);
byId("btn-explain").addEventListener("click", () => {
  if (!canPlay() || !hint) return;
  hint.explained = true;
  G.selected = { row: rowOf(hint.index), col: colOf(hint.index) };
  const title = hint.setup ? TECHNIQUES.locked : TECHNIQUES[hint.type];
  status.textContent = [title && `${title}.`, hint.setup, hint.explanation].filter(Boolean).join(" ");
  renderBoard();
});
byId("btn-reveal").addEventListener("click", () => {
  if (canPlay() && hint?.explained) place(rowOf(hint.index), colOf(hint.index), hint.num);
});
E.btnErase.addEventListener("click", erase);
E.btnUndo.addEventListener("click", undo);
E.btnNotes.addEventListener("click", () => {
  if (!canPlay()) return;
  if (highlightMode) {
    toggleHighlight();
    G.noteMode = true;
  } else G.noteMode = !G.noteMode;
  refresh();
});

function renderHighlightControls() {
  const toggle = byId("btn-highlight");
  toggle.classList.toggle("active-tool", highlightMode);
  toggle.setAttribute("aria-pressed", highlightMode);
  for (const button of E.numpad.querySelectorAll(".num-btn")) {
    if (highlightMode) {
      button.setAttribute("aria-label", `Highlight ${button.dataset.num}`);
      button.setAttribute("aria-pressed", Number(button.dataset.num) === highlightedDigit);
    } else {
      button.removeAttribute("aria-label");
      button.removeAttribute("aria-pressed");
    }
  }
}

function toggleHighlight() {
  if (!canPlay()) return;
  highlightMode = !highlightMode;
  highlightedDigit = 0;
  renderHighlightControls();
  renderBoard();
}

byId("btn-highlight").addEventListener("click", toggleHighlight);
E.numpad.querySelectorAll(".num-btn").forEach(button => {
  button.addEventListener("click", () => onNumInput(Number(button.dataset.num)));
});

document.addEventListener("keydown", event => {
  if (!S.game.classList.contains("active")) return;
  const key = event.key.toLowerCase();
  if (key === "escape" || key === "p") { event.preventDefault(); togglePause(); return; }
  if (paused) return;
  if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); undo(); focusCell(); return; }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (/^[1-9]$/.test(key)) onNumInput(Number(key));
  else if (["0", "backspace", "delete"].includes(key)) { event.preventDefault(); erase(); }
  else if (key === "n") E.btnNotes.click();
  else if (key === "h") toggleHighlight();
  const moves = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] };
  if (!Object.hasOwn(moves, key)) return;
  event.preventDefault();
  const [dr, dc] = moves[key];
  const clamp = value => Math.min(8, Math.max(0, value));
  onCellClick(clamp(G.selected.row + dr), clamp(G.selected.col + dc));
});

function togglePause() {
  if (!S.game.classList.contains("active")) return;
  paused = !paused;
  E.pauseOverlay.classList.toggle("hidden", !paused);
  document.querySelector(".game-main").inert = paused;
  E.btnPause.textContent = paused ? "▶" : "⏸";
  E.btnPause.title = paused ? "Resume game" : "Pause game";
  if (paused) {
    stopClock();
    save();
    E.btnResume.focus();
  } else {
    startClock();
    focusCell();
  }
}

function leave() {
  stopClock();
  save();
  if (returnSave) {
    const stored = returnSave;
    returnSave = undefined;
    restore(stored);
  } else menu();
}

E.btnBack.addEventListener("click", leave);
E.btnPause.addEventListener("click", togglePause);
E.btnResume.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && canPlay()) togglePause();
});
window.addEventListener("pagehide", () => {
  if (canPlay()) togglePause();
});

E.diffTabs.forEach(tab => tab.addEventListener("click", () => {
  selectedDiff = tab.dataset.diff;
  E.diffTabs.forEach(item => {
    item.classList.toggle("active", item === tab);
    item.setAttribute("aria-pressed", item === tab);
  });
}));
E.btnStart.addEventListener("click", () => createGame("standard", selectedDiff));
byId("btn-continue").addEventListener("click", () => {
  const stored = latestSave();
  if (stored) restore(stored);
});

function dailyDate(daysAgo = 0) {
  return new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
}

function dailyDifficulty(date) {
  return DIFFICULTIES[Math.floor(Date.parse(date) / 86400000) % DIFFICULTIES.length];
}

function playDaily(date) {
  if (dialog.open) dialog.close();
  const stored = data.saves[`daily-${date}`];
  if (stored) restore(stored);
  else createGame("daily", dailyDifficulty(date), date);
}

function openDialog(title) {
  byId("dialog-title").textContent = title;
  dialogContent.replaceChildren();
  dialog.showModal();
}

function addDialogButton(label, action) {
  const button = document.createElement("button");
  button.className = "btn-ghost";
  button.textContent = label;
  button.addEventListener("click", action);
  dialogContent.append(button);
}

byId("btn-daily").addEventListener("click", () => playDaily(dailyDate()));
function renderArchive() {
  const archive = byId("setting-archive");
  archive.replaceChildren();
  for (let daysAgo = 0; daysAgo < 30; daysAgo++) {
    const date = dailyDate(daysAgo);
    const progress = data.saves[`daily-${date}`] ? " · In progress" :
      data.attempts.some(result => result.date === date && result.won) ? " · Solved" : "";
    const button = document.createElement("button");
    button.className = "btn-ghost";
    button.textContent = `${date} · ${dailyDifficulty(date)}${progress}`;
    button.addEventListener("click", () => playDaily(date));
    archive.append(button);
  }
}

function practicePrompt(type) {
  if (type === "locked") return "Use locked candidates to find the digit for the highlighted cell.";
  return type === "naked" ? "Find the highlighted cell’s only possible digit." :
    "Find the digit that can go only in the highlighted cell within its highlighted unit.";
}

function practice(type) {
  if (dialog.open) dialog.close();
  if (canPlay()) {
    stopClock();
    save();
    returnSave = data.saves[G.id];
  }
  const diff = { naked: "easy", hidden: "medium", locked: "hard" }[type];
  const pool = PUZZLES[DIFFICULTIES.indexOf(diff)];
  const [puzzle, solution] = pool[Math.floor(Math.random() * pool.length)].map(gridFromString);
  const { board, step } = analyzePuzzle(puzzle).examples[type];
  createGame("practice", diff, undefined, step, [board, solution]);
  G.selected = { row: rowOf(step.index), col: colOf(step.index) };
  marked = [];
  hint = { ...step, practice: true };
  renderBoard();
  focusCell();
}

byId("btn-practice").addEventListener("click", () => {
  openDialog("Practice a technique");
  for (const type of Object.keys(TECHNIQUES)) addDialogButton(TECHNIQUES[type], () => practice(type));
});
byId("btn-practice-hint").addEventListener("click", () => {
  if (canPlay() && hint) practice(hint.setup ? "locked" : hint.type);
});

function renderStats() {
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Difficulty</th><th>Solved</th><th>Completion</th><th>Best classic</th></tr></thead>";
  const body = table.createTBody();
  for (const diff of DIFFICULTIES) {
    const attempts = data.attempts.filter(result => result.diff === diff);
    const wins = attempts.filter(result => result.won);
    const timed = wins.filter(result => result.mode === "classic").map(result => result.seconds);
    const row = body.insertRow();
    for (const value of [diff, wins.length, attempts.length ? `${Math.round(wins.length / attempts.length * 100)}%` : "—",
      timed.length ? formatTime(Math.min(...timed)) : "—"]) row.insertCell().textContent = value;
  }
  byId("setting-stats").replaceChildren(table);
}

byId("btn-setting").addEventListener("click", () => {
  renderStats();
  renderArchive();
  showScreen("setting");
  byId("setting-title").focus();
});

byId("btn-setting-back").addEventListener("click", () => {
  menu();
  byId("btn-setting").focus();
});

function finish(won) {
  stopClock();
  const seconds = Math.floor(G.elapsed / 1000);
  if (G.kind === "practice") {
    E.endBadge.textContent = "✓";
    E.endHeading.textContent = "Practice complete";
    E.endSub.textContent = TECHNIQUES[G.exercise.technique];
    E.endMsg.textContent = G.exercise.explanation;
  } else {
    const personalBest = won && G.mode === "classic" && !data.attempts.some(result =>
      result.won && result.mode === "classic" && result.diff === G.diff && result.seconds <= seconds);
    data.attempts.push({ diff: G.diff, mode: G.mode, date: G.date, won, seconds });
    delete data.saves[G.id];
    persist();
    const stars = calcStars(won, G.mistakes, G.hintsUsed, G.mode === "zen" ? 0 : seconds, G.diff);
    E.endBadge.textContent = won ? "✓" : "×";
    E.endHeading.textContent = won ? "Puzzle complete!" : "Too many mistakes";
    E.endSub.textContent = personalBest ? "New Personal Best" : `${G.diff[0].toUpperCase() + G.diff.slice(1)} · ${G.mode === "zen" ? "Zen" : "Classic"}`;
    E.endMsg.textContent = won ? "" : "You reached the three-mistake limit.";
    E.esTime.textContent = G.mode === "zen" ? "—" : formatTime(seconds);
    E.esMistakes.textContent = G.mistakes;
    E.esHints.textContent = G.hintsUsed;
    E.esStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    if (won && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) spawnInkSplash();
  }
  document.querySelector(".end-stats-grid").hidden = G.kind === "practice";
  byId("btn-share").hidden = !G.date;
  byId("btn-share").textContent = "Copy Daily Result";
  G.won = won;
  E.btnNewPuzzle.textContent = returnSave ? "Return to puzzle" : G.kind === "practice" ? "Practice again" : "New Puzzle";
  if (won) SFX.complete(); else SFX.fail();
  showScreen("end");
  E.btnNewPuzzle.focus();
}

byId("btn-share").addEventListener("click", async () => {
  const result = `Sudoku Zen Daily ${G.date} · ${G.diff}\n${G.won ? "Solved" : "Attempted"} · ${G.mode === "zen" ? "Zen mode" : formatTime(Math.floor(G.elapsed / 1000))}\n${G.mistakes} mistakes · ${G.hintsUsed} hints`;
  try {
    await navigator.clipboard.writeText(result);
    byId("btn-share").textContent = "Copied";
  } catch {
    openDialog("Daily result");
    const field = document.createElement("textarea");
    field.value = result;
    field.readOnly = true;
    dialogContent.append(field);
    field.select();
  }
});
E.btnNewPuzzle.addEventListener("click", () => {
  if (returnSave) {
    const stored = returnSave;
    returnSave = undefined;
    restore(stored);
  } else if (G.kind === "practice") practice(G.exercise.technique);
  else createGame("standard", G.diff);
});
E.btnMenuEnd.addEventListener("click", () => { returnSave = undefined; menu(); });

buildMiniDemo();
menu();
