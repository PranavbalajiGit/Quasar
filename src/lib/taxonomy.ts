import { slugify } from "@/lib/utils";

export interface TopicSeed {
  slug: string;
  name: string;
  description: string;
  keywords: string[];
}

/**
 * The initial topic taxonomy. Kept data-driven: the UI reads topics from the
 * database, and classifiers match keywords here. Admins can extend the table.
 */
export const TOPIC_TAXONOMY: TopicSeed[] = [
  {
    slug: "llms",
    name: "LLMs",
    description: "Large language models, pretraining, reasoning, and prompting.",
    keywords: ["llm", "language model", "transformer", "gpt", "claude", "gemini", "llama", "qwen", "mistral", "reasoning", "context window", "token"],
  },
  {
    slug: "agents",
    name: "Agents and Agentic AI",
    description: "Tool use, planning, orchestration, and autonomous systems.",
    keywords: ["agent", "agentic", "tool use", "function calling", "mcp", "model context protocol", "orchestration", "workflow", "autonomous", "computer use"],
  },
  {
    slug: "rag-search",
    name: "RAG and Search",
    description: "Retrieval, vector search, grounding, and knowledge systems.",
    keywords: ["rag", "retrieval", "vector", "embedding", "semantic search", "rerank", "grounding", "knowledge base", "hybrid search"],
  },
  {
    slug: "multimodal",
    name: "Multimodal AI",
    description: "Models that combine text, images, audio, and video.",
    keywords: ["multimodal", "vision-language", "vlm", "image-text", "audio-language", "omni", "cross-modal"],
  },
  {
    slug: "computer-vision",
    name: "Computer Vision",
    description: "Image understanding, detection, segmentation, and 3D vision.",
    keywords: ["computer vision", "image classification", "detection", "segmentation", "diffusion", "image generation", "video generation", "3d", "nerf", "gaussian splatting"],
  },
  {
    slug: "nlp",
    name: "NLP",
    description: "Natural language processing, translation, and text understanding.",
    keywords: ["nlp", "natural language", "translation", "summarization", "named entity", "sentiment", "tokenization", "text classification"],
  },
  {
    slug: "speech-audio",
    name: "Speech and Audio",
    description: "Speech recognition, synthesis, music, and audio models.",
    keywords: ["speech", "audio", "voice", "tts", "asr", "whisper", "music generation", "speech-to-text"],
  },
  {
    slug: "robotics",
    name: "Robotics",
    description: "Embodied AI, manipulation, navigation, and robot learning.",
    keywords: ["robot", "robotics", "embodied", "manipulation", "locomotion", "navigation", "sim-to-real", "humanoid"],
  },
  {
    slug: "infrastructure",
    name: "AI Infrastructure and MLOps",
    description: "Serving, orchestration, observability, and platform engineering.",
    keywords: ["infrastructure", "mlops", "serving", "kubernetes", "gpu", "distributed", "pipeline", "observability", "deployment", "vllm", "sglang", "triton"],
  },
  {
    slug: "training",
    name: "Model Training and Fine-tuning",
    description: "Pretraining, post-training, alignment, and adaptation.",
    keywords: ["training", "fine-tuning", "finetuning", "lora", "rlhf", "dpo", "pretraining", "distillation", "quantization-aware", "post-training", "synthetic data"],
  },
  {
    slug: "inference",
    name: "Inference and Optimization",
    description: "Latency, throughput, quantization, and efficient inference.",
    keywords: ["inference", "quantization", "latency", "throughput", "speculative decoding", "kv cache", "flash attention", "optimization", "efficient", "int4", "int8"],
  },
  {
    slug: "evaluation",
    name: "Evaluation and Benchmarks",
    description: "Benchmarks, evals, red teaming, and measurement.",
    keywords: ["evaluation", "benchmark", "eval", "leaderboard", "red team", "accuracy", "test set", "measurement", "arena"],
  },
  {
    slug: "open-source",
    name: "Open Source",
    description: "Open weights, open-source tools, and community releases.",
    keywords: ["open source", "open-source", "open weights", "apache", "mit license", "community", "github", "hugging face"],
  },
  {
    slug: "safety-security",
    name: "AI Safety and Security",
    description: "Alignment, interpretability, privacy, and adversarial risk.",
    keywords: ["safety", "alignment", "security", "privacy", "interpretability", "jailbreak", "adversarial", "guardrail", "red team", "watermark"],
  },
  {
    slug: "generative-media",
    name: "Generative Image and Video",
    description: "Image, video, 3D, and creative generation systems.",
    keywords: ["image generation", "video generation", "diffusion model", "text-to-image", "text-to-video", "flux", "stable diffusion", "midjourney", "creative"],
  },
];

export function topicSeedBySlug(slug: string): TopicSeed | undefined {
  return TOPIC_TAXONOMY.find((topic) => topic.slug === slug);
}

const TOPIC_LOOKUP = new Map(TOPIC_TAXONOMY.map((topic) => [topic.slug, topic]));

function keywordMatches(haystack: string, keyword: string): boolean {
  if (keyword.includes(" ")) return haystack.includes(keyword);
  return new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(haystack);
}

/** Rule-based topic classification: transparent, fast, and free. */
export function classifyTopics(
  text: string,
  hints: string[] = [],
  max = 3,
): string[] {
  const haystack = `${text} ${hints.join(" ")}`.toLowerCase();
  const scored = TOPIC_TAXONOMY.map((topic) => {
    let score = 0;
    for (const keyword of topic.keywords) {
      if (keywordMatches(haystack, keyword)) {
        score += keyword.includes(" ") ? 3 : 2;
      }
    }
    if (hints.some((hint) => slugify(hint) === topic.slug)) score += 8;
    return { slug: topic.slug, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return ["llms"];
  return scored.slice(0, max).map((entry) => entry.slug);
}

export function topicName(slug: string): string {
  return TOPIC_LOOKUP.get(slug)?.name ?? slug;
}
