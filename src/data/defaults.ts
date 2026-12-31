import type { Settings, Topic } from './types';

/** Reads the week start and clock style people already use on this device. */
function regional(): Pick<Settings, 'weekStart' | 'timeFormat'> {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
    const first = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1;
    const h12 = new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' }).resolvedOptions().hour12;
    return { weekStart: first === 7 ? 0 : 1, timeFormat: h12 ? '12h' : '24h' };
  } catch {
    return { weekStart: 1, timeFormat: '12h' };
  }
}

export const SETTINGS_ID = 'me';

export const defaultSettings = (): Omit<Settings, 'createdAt' | 'updatedAt'> => ({
  id: SETTINGS_ID,
  name: '',
  about: '',
  avatarId: null,
  onboarded: false,
  timeZone: 'auto',
  theme: 'auto',
  accent: 'auto',
  fonts: 'lora',
  ...regional(),
  sounds: true,
  calm: false,
  showClimb: true,
  browserNotifications: false,
  waterTarget: null,
  waterSizes: [150, 250, 500],
  sleepTarget: 480,
  bedtime: '23:00',
  wakeTime: '07:00',
  focusTarget: 120,
  studyTarget: 120,
  weeklyStudyTarget: 600,
  weeklyProblemTarget: 10,
  skipsAreRest: false,
  journalStart: 'free',
  journalLines: true,
  hidePreviews: false,
  mail: null,
  journalLock: null,
  wellness: [
    { id: 'water', label: 'Drink water' },
    { id: 'sleep', label: 'Sleep sufficiently' },
    { id: 'exercise', label: 'Exercise' },
    { id: 'food', label: 'Eat mindfully' },
    { id: 'breaks', label: 'Take breaks' },
    { id: 'stretch', label: 'Stretch' },
    { id: 'outdoors', label: 'Spend time outdoors' },
    { id: 'reflect', label: 'Reflect' },
  ],
  nudges: {
    water: { on: false, every: 120, from: '09:00', to: '21:00' },
    bedtime: { on: false, time: '22:30' },
    wake: { on: false, time: '07:00' },
    journal: { on: false, time: '21:30' },
    wrapUp: { on: false, time: '20:00' },
    tasks: { on: true, lead: 10 },
    overdue: { on: true, after: 15 },
  },
  score: { weights: { tasks: 35, habits: 25, focus: 15, health: 10, placement: 10, journal: 5 }, levels: [25, 50, 75] },
  pomodoro: { focus: 25, short: 5, long: 15, cycle: 4, autoBreak: false },
  resume: {
    status: 'not-started',
    url: '',
    notes: '',
    checklist: [
      'One page, clean layout',
      'Contact details and profile links',
      'Education with scores',
      'Two or three projects with measurable results',
      'Skills grouped by strength',
      'Achievements and responsibilities',
      'Read aloud for errors',
      'Reviewed by someone else',
    ].map((text, i) => ({ id: `r${i + 1}`, text, done: false })),
    updatedOn: null,
  },
  lastBackup: null,
});

/* ---- the placement syllabus ------------------------------------------- */

type Syllabus = Record<Topic['track'], [name: string, slug: string, concepts: string[]][]>;

const SYLLABUS: Syllabus = {
  dsa: [
    ['Arrays', 'arrays', ['Traversal and in-place updates', 'Prefix sums and difference arrays', 'Kadane\u2019s algorithm', 'Rotation and cyclic placement', 'Matrix traversal', 'Merging intervals']],
    ['Strings', 'strings', ['Palindromes and reversals', 'Anagrams and frequency counts', 'String builders and immutability', 'Pattern matching (KMP, Z)', 'Parsing and tokenising']],
    ['Hashing', 'hashing', ['Hash map and set basics', 'Counting and grouping', 'Prefix sum with a hash map', 'Collisions and load factor', 'Custom keys']],
    ['Two Pointers', 'two-pointers', ['Opposite ends on sorted data', 'Fast and slow pointers', 'Partitioning in place', 'Three-sum style problems']],
    ['Sliding Window', 'sliding-window', ['Fixed-size window', 'Variable-size window', 'Window with a frequency map', 'Window maximum with a deque']],
    ['Binary Search', 'binary-search', ['Exact match and boundaries', 'Lower and upper bound', 'Rotated sorted arrays', 'Binary search on the answer', 'Search in a matrix']],
    ['Sorting', 'sorting', ['Merge sort', 'Quick sort and partitioning', 'Heap sort', 'Counting and radix sort', 'Custom comparators', 'Stability and complexity']],
    ['Linked Lists', 'linked-lists', ['Reversal, whole and in groups', 'Cycle detection', 'Merging sorted lists', 'Middle and n-th from the end', 'Copy with random pointers']],
    ['Stacks', 'stacks', ['Balanced brackets', 'Monotonic stack', 'Next greater element', 'Largest rectangle in a histogram', 'Min stack']],
    ['Queues', 'queues', ['Queue and circular queue', 'Deque', 'Queue with two stacks', 'Monotonic queue', 'BFS with a queue']],
    ['Recursion', 'recursion', ['Base case and call stack', 'Recursion tree and complexity', 'Subsequences', 'Divide and conquer', 'Recursion to iteration']],
    ['Backtracking', 'backtracking', ['Subsets and combinations', 'Permutations', 'N-Queens', 'Sudoku and word search', 'Pruning']],
    ['Trees', 'trees', ['Traversals, recursive and iterative', 'Height, diameter, balance', 'Level order and views', 'Lowest common ancestor', 'Path sums', 'Building from traversals']],
    ['Binary Search Trees', 'bst', ['Search, insert, delete', 'Validating a BST', 'K-th smallest', 'Successor and predecessor', 'Balanced trees in outline']],
    ['Heaps', 'heaps', ['Heap operations', 'Top K elements', 'Merge K sorted lists', 'Median of a stream', 'Task scheduling']],
    ['Graphs', 'graphs', ['Representation', 'BFS and DFS', 'Connected components', 'Topological sort', 'Shortest paths (Dijkstra, Bellman-Ford)', 'Union-find', 'Minimum spanning tree', 'Cycle detection']],
    ['Dynamic Programming', 'dp', ['Memoisation and tabulation', 'One-dimensional DP', 'Grid DP', 'Knapsack family', 'Longest common subsequence', 'Longest increasing subsequence', 'Partition DP', 'DP on trees']],
    ['Greedy Algorithms', 'greedy', ['Interval scheduling', 'Activity selection', 'Jump game family', 'Huffman coding', 'Proving a greedy choice']],
  ],
  language: [
    ['Java', 'java', ['Classes, objects, constructors', 'Inheritance and interfaces', 'Collections framework', 'Generics', 'Exceptions', 'Streams and lambdas', 'Threads and concurrency', 'JVM memory and garbage collection', 'String handling', 'Input and output for contests']],
    ['Python', 'python', ['Data types and slicing', 'Comprehensions and generators', 'Functions, closures, decorators', 'Classes and dunder methods', 'Collections and itertools', 'Exceptions and context managers', 'Modules and virtual environments', 'Typing', 'NumPy and pandas basics', 'The GIL and concurrency']],
    ['SQL', 'sql', ['Select, filter, sort', 'Joins', 'Grouping and having', 'Subqueries', 'Common table expressions', 'Window functions', 'Constraints and keys', 'Indexes', 'Transactions', 'Query tuning']],
  ],
  core: [
    ['OOP', 'oop', ['Encapsulation', 'Abstraction', 'Inheritance', 'Polymorphism', 'Abstract classes and interfaces', 'Composition over inheritance', 'SOLID principles', 'Common design patterns']],
    ['DBMS', 'dbms', ['ER model', 'Keys and constraints', 'Normalisation to BCNF', 'Transactions and ACID', 'Isolation levels', 'Indexing and B+ trees', 'Locking and deadlocks', 'SQL and NoSQL trade-offs']],
    ['Operating Systems', 'os', ['Processes and threads', 'CPU scheduling', 'Synchronisation', 'Deadlocks', 'Memory management and paging', 'Virtual memory and page replacement', 'File systems', 'Inter-process communication']],
    ['Computer Networks', 'networks', ['OSI and TCP/IP models', 'IP addressing and subnetting', 'TCP and UDP', 'Congestion and flow control', 'DNS and HTTP', 'HTTPS and TLS', 'Routing basics', 'Sockets']],
    ['Software Engineering', 'software-engineering', ['Development life cycles', 'Agile and Scrum', 'Requirements and design documents', 'Testing levels', 'Version control workflows', 'CI and CD', 'Code review', 'UML basics']],
    ['Computer Architecture', 'architecture', ['Number systems', 'Instruction cycle', 'Pipelining and hazards', 'Cache organisation', 'Memory hierarchy', 'Input and output organisation', 'Addressing modes']],
  ],
  ai: [
    ['Machine Learning', 'ml', ['Linear and logistic regression', 'Bias and variance', 'Regularisation', 'Trees, forests, boosting', 'Support vector machines', 'Clustering', 'Feature engineering', 'Cross-validation']],
    ['Deep Learning', 'dl', ['Backpropagation', 'Activation and loss functions', 'Optimisers', 'Convolutional networks', 'Recurrent networks and LSTM', 'Attention and transformers', 'Regularisation in practice']],
    ['NLP', 'nlp', ['Tokenisation', 'Embeddings', 'Sequence labelling', 'Language models', 'Transformer encoders', 'Text classification', 'Evaluation for text']],
    ['Generative AI', 'genai', ['How language models generate', 'Prompt design', 'Sampling and temperature', 'Context windows', 'Tool use and agents', 'Safety and hallucination']],
    ['RAG', 'rag', ['Chunking', 'Embedding models', 'Vector stores', 'Retrieval and re-ranking', 'Grounded answers with sources', 'Evaluating retrieval']],
    ['Fine-tuning', 'fine-tuning', ['When to fine-tune', 'Preparing a dataset', 'LoRA and QLoRA', 'Instruction tuning', 'Avoiding overfitting', 'Comparing with the base model']],
    ['Model evaluation', 'evaluation', ['Precision, recall, F1', 'ROC and AUC', 'Regression metrics', 'Confusion matrix', 'Offline and online evaluation', 'Data leakage']],
    ['Deployment', 'deployment', ['Containers', 'Environment and dependencies', 'Cloud basics', 'Monitoring and drift', 'Versioning data and models']],
    ['FastAPI', 'fastapi', ['Routes and path operations', 'Pydantic models', 'Dependency injection', 'Async endpoints', 'Authentication', 'Testing an API']],
    ['Model serving', 'serving', ['Batch and real-time inference', 'Latency and throughput', 'Quantisation', 'Serving frameworks', 'Caching and scaling']],
  ],
};

/** The syllabus as untouched topics. Fixed ids mean it can never be added twice. */
export function syllabusTopics(): Omit<Topic, 'createdAt' | 'updatedAt'>[] {
  return (Object.keys(SYLLABUS) as Topic['track'][]).flatMap((track) =>
    SYLLABUS[track].map(([name, slug, concepts], order) => ({
      id: `${track}-${slug}`,
      track,
      name,
      status: 'new' as const,
      confidence: 0,
      checklist: concepts.map((text, i) => ({ id: `c${i + 1}`, text, done: false })),
      reviseOn: null,
      revisedOn: null,
      notes: '',
      resources: [],
      projectIds: [],
      custom: false,
      order,
      completedOn: null,
    })),
  );
}
