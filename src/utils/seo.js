export const SITE_URL = 'https://blog.jesusflorez.cloud'
export const SITE_NAME = 'Blog de Jesús Flórez'
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`
export const AUTHOR_URL = 'https://jesusflorez.cloud'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function upsertMeta(selector, attrs) {
  let element = document.head.querySelector(selector)

  if (!element) {
    element = document.createElement('meta')
    if (attrs.name) element.setAttribute('name', attrs.name)
    if (attrs.property) element.setAttribute('property', attrs.property)
    document.head.appendChild(element)
  }

  element.setAttribute('content', attrs.content)
}

function removeMeta(selector) {
  const el = document.head.querySelector(selector)
  if (el) el.remove()
}

function setCanonical(url) {
  let canonical = document.head.querySelector('link[rel="canonical"]')

  if (!canonical) {
    canonical = document.createElement('link')
    canonical.setAttribute('rel', 'canonical')
    document.head.appendChild(canonical)
  }

  canonical.setAttribute('href', url)
}

function setJsonLd(payload) {
  let script = document.getElementById('seo-json-ld')

  if (!script) {
    script = document.createElement('script')
    script.type = 'application/ld+json'
    script.id = 'seo-json-ld'
    document.head.appendChild(script)
  }

  script.textContent = JSON.stringify(Array.isArray(payload) ? payload : payload)
}

/**
 * Estimate word count from markdown content.
 * Strips code blocks, images and frontmatter before counting.
 */
function estimateWordCount(content = '') {
  const stripped = content
    .replace(/```[\s\S]*?```/g, '')   // fenced code blocks
    .replace(/`[^`]+`/g, '')          // inline code
    .replace(/!\[.*?\]\(.*?\)/g, '')  // images
    .replace(/\[.*?\]\(.*?\)/g, '')   // links (keep label)
    .replace(/#{1,6}\s/g, '')         // headings
    .replace(/[*_~>|-]/g, '')         // markdown symbols
    .trim()

  const words = stripped.split(/\s+/).filter(Boolean)
  return words.length
}

/**
 * Make sure an image URL is absolute.
 */
function absoluteImage(src) {
  if (!src) return DEFAULT_OG_IMAGE
  if (src.startsWith('http://') || src.startsWith('https://')) return src
  // relative public path → prepend site URL
  return `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`
}

const INDEX_ROBOTS = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
const NOINDEX_ROBOTS = 'noindex, follow'

// ─── Public API ───────────────────────────────────────────────────────────────

export function getPostUrl(path) {
  return `${SITE_URL}${path}`
}

// ─── Home page SEO ────────────────────────────────────────────────────────────

export function setHomeSeo({ noindex = false } = {}) {
  const title = `${SITE_NAME} | Programación competitiva y tecnología`
  const description =
    'Artículos sobre programación competitiva, ICPC, CCPL, Python, Java y tecnología para LATAM.'
  const canonical = `${SITE_URL}/`
  const keywords =
    'programación competitiva, ICPC, CCPL, Codeforces, algoritmos, Python, Java, Spring Boot, React, tecnología, LATAM, Jesús Flórez'

  document.title = title
  setCanonical(canonical)

  upsertMeta('meta[name="description"]', { name: 'description', content: description })
  upsertMeta('meta[name="keywords"]', { name: 'keywords', content: keywords })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: noindex ? NOINDEX_ROBOTS : INDEX_ROBOTS })

  // Open Graph
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' })
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: DEFAULT_OG_IMAGE })
  upsertMeta('meta[property="og:image:width"]', { property: 'og:image:width', content: '1200' })
  upsertMeta('meta[property="og:image:height"]', { property: 'og:image:height', content: '630' })

  // Remove article-specific tags if navigating back from a post
  removeMeta('meta[property="article:published_time"]')
  removeMeta('meta[property="article:modified_time"]')
  removeMeta('meta[property="article:author"]')
  removeMeta('meta[property="article:section"]')

  // Twitter
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' })
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title })
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description })
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: DEFAULT_OG_IMAGE })

  setJsonLd({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    description,
    url: canonical,
    inLanguage: 'es',
    publisher: {
      '@type': 'Person',
      name: 'Jesús Flórez',
      url: AUTHOR_URL
    }
  })
}

// ─── Author page SEO ──────────────────────────────────────────────────────────

export function setAuthorSeo() {
  const title = `Jesús Flórez | ${SITE_NAME}`
  const description =
    'Jesús Flórez — desarrollador de software y autor del blog, especializado en programación competitiva y tecnología para LATAM.'
  const canonical = `${SITE_URL}/autor/jesus-florez`

  document.title = title
  setCanonical(canonical)

  upsertMeta('meta[name="description"]', { name: 'description', content: description })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: INDEX_ROBOTS })

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'profile' })
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: `${SITE_URL}/authors/jesus-florez.jpeg` })

  removeMeta('meta[property="article:published_time"]')
  removeMeta('meta[property="article:modified_time"]')
  removeMeta('meta[property="article:author"]')
  removeMeta('meta[property="article:section"]')

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary' })
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title })
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description })

  setJsonLd({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: canonical,
    mainEntity: {
      '@type': 'Person',
      name: 'Jesús Flórez',
      url: AUTHOR_URL,
      image: `${SITE_URL}/authors/jesus-florez.jpeg`,
      jobTitle: 'Desarrollador de software',
      sameAs: [
        'https://github.com/dvchinx',
        'https://www.linkedin.com/in/dvchinx/',
        AUTHOR_URL
      ]
    }
  })
}

// ─── Not Found (404) SEO ──────────────────────────────────────────────────────

export const NOT_FOUND_TITLE = `Página no encontrada | ${SITE_NAME}`
export const NOT_FOUND_DESCRIPTION =
  'La página que buscas no existe. Vuelve al inicio para explorar los artículos publicados.'

/**
 * A 404 must never be indexed. nginx serves this page with a real 404 status,
 * and the noindex tag keeps it out of the index if it is reached some other way.
 */
export function setNotFoundSeo() {
  document.title = NOT_FOUND_TITLE

  upsertMeta('meta[name="description"]', { name: 'description', content: NOT_FOUND_DESCRIPTION })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: NOINDEX_ROBOTS })

  // A 404 has no canonical URL of its own — leaving a stale one would tell
  // Google this is a duplicate of whatever page was rendered before.
  const canonical = document.head.querySelector('link[rel="canonical"]')
  if (canonical) canonical.remove()

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: NOT_FOUND_TITLE })
  upsertMeta('meta[property="og:description"]', {
    property: 'og:description',
    content: NOT_FOUND_DESCRIPTION
  })

  removeMeta('meta[property="article:published_time"]')
  removeMeta('meta[property="article:modified_time"]')
  removeMeta('meta[property="article:author"]')
  removeMeta('meta[property="article:section"]')

  const jsonLd = document.getElementById('seo-json-ld')
  if (jsonLd) jsonLd.remove()
}

// ─── Utility pages (newsletter, privacidad) ───────────────────────────────────

export const PRIVACY_TITLE = 'Política de tratamiento de datos'
export const PRIVACY_DESCRIPTION =
  'Cómo se recogen, usan y protegen los datos de quienes se suscriben al newsletter del blog (Ley 1581 de 2012).'

/**
 * Pages outside the content graph. With `path` the page is indexable and gets
 * a canonical; without it (newsletter confirm/preferences, reached only through
 * personal links with a token) it is noindex and carries no canonical.
 */
export function setUtilityPageSeo({ title, description, path }) {
  const fullTitle = `${title} | ${SITE_NAME}`
  document.title = fullTitle

  upsertMeta('meta[name="description"]', { name: 'description', content: description })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: path ? 'index, follow' : 'noindex, nofollow' })

  if (path) {
    setCanonical(`${SITE_URL}${path}`)
  } else {
    const canonical = document.head.querySelector('link[rel="canonical"]')
    if (canonical) canonical.remove()
  }

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: fullTitle })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description })
  if (path) upsertMeta('meta[property="og:url"]', { property: 'og:url', content: `${SITE_URL}${path}` })

  removeMeta('meta[property="article:published_time"]')
  removeMeta('meta[property="article:modified_time"]')
  removeMeta('meta[property="article:author"]')
  removeMeta('meta[property="article:section"]')

  const jsonLd = document.getElementById('seo-json-ld')
  if (jsonLd) jsonLd.remove()
}

// ─── Category page SEO ────────────────────────────────────────────────────────

export const CATEGORY_INFO = {
  tech: {
    slug: 'tecnologia',
    label: 'Tecnología',
    title: `Artículos de Tecnología | ${SITE_NAME}`,
    description:
      'Artículos de tecnología: Java, Python, Spring Boot, React y arquitectura de software para desarrolladores LATAM.'
  },
  coding: {
    slug: 'programacion-competitiva',
    label: 'Programación Competitiva',
    title: `Programación Competitiva | ${SITE_NAME}`,
    description:
      'Ejercicios y soluciones de programación competitiva: ICPC, CCPL, Codeforces y algoritmos explicados paso a paso.'
  }
}

export function setCategorySeo(categoriaCode, { noindex = false } = {}) {
  const info = CATEGORY_INFO[categoriaCode]
  if (!info) return setHomeSeo({ noindex })

  const canonical = `${SITE_URL}/categoria/${info.slug}`

  document.title = info.title
  setCanonical(canonical)

  upsertMeta('meta[name="description"]', { name: 'description', content: info.description })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: noindex ? NOINDEX_ROBOTS : INDEX_ROBOTS })

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' })
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: info.title })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: info.description })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: DEFAULT_OG_IMAGE })

  removeMeta('meta[property="article:published_time"]')
  removeMeta('meta[property="article:modified_time"]')
  removeMeta('meta[property="article:author"]')
  removeMeta('meta[property="article:section"]')

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' })
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: info.title })
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: info.description })
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: DEFAULT_OG_IMAGE })

  setJsonLd([
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: info.title,
      description: info.description,
      url: canonical,
      isPartOf: {
        '@type': 'Blog',
        name: SITE_NAME,
        url: `${SITE_URL}/`
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Blog', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: info.label, item: canonical }
      ]
    }
  ])
}

// ─── Post page SEO ────────────────────────────────────────────────────────────

// Google corta el título del resultado hacia los 60 caracteres: el nombre del
// blog solo se añade cuando cabe, para no gastar ese espacio en la marca.
const MAX_SEARCH_TITLE_LENGTH = 60

export function buildPostTitle(metadata) {
  const base = metadata.seoTitulo || metadata.titulo
  const withSite = `${base} | ${SITE_NAME}`
  return withSite.length <= MAX_SEARCH_TITLE_LENGTH ? withSite : base
}

/**
 * Pure computation of all SEO data for a post — no DOM access.
 * Shared between the client (setPostSeo) and the build-time prerender script.
 */
export function buildPostSeoData(post) {
  const { metadata, content } = post

  // <title> usa seoTitulo (pensado para buscadores); las tarjetas sociales,
  // sin ese límite de longitud, muestran el título editorial del post.
  const title = buildPostTitle(metadata)
  const socialTitle = metadata.titulo
  const description =
    metadata.descripcion || 'Artículo técnico de programación y tecnología.'
  const canonical = getPostUrl(metadata.path)
  const image = absoluteImage(metadata.imagenPortada)
  const author = metadata.nombreAutor || 'Jesús Flórez'
  const datePublished = metadata.fecha || new Date().toISOString().split('T')[0]
  const dateModified = metadata.fechaActualizacion || datePublished
  const tags = Array.isArray(metadata.etiquetas) ? metadata.etiquetas : []
  const section =
    metadata.categoria === 'coding' ? 'Programación competitiva' : 'Tecnología'
  const wordCount = estimateWordCount(content)
  const keywords = metadata.keywords || tags.join(', ')

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      '@id': canonical,
      headline: metadata.titulo,
      description,
      url: canonical,
      datePublished,
      dateModified,
      wordCount,
      inLanguage: 'es',
      articleSection: section,
      keywords,
      image: {
        '@type': 'ImageObject',
        url: image,
        width: 1200,
        height: 630
      },
      author: {
        '@type': 'Person',
        name: author,
        url: `${SITE_URL}/autor/jesus-florez`
      },
      publisher: {
        '@type': 'Person',
        name: 'Jesús Flórez',
        url: AUTHOR_URL
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonical
      },
      isPartOf: {
        '@type': 'Blog',
        name: SITE_NAME,
        url: `${SITE_URL}/`
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Blog', item: `${SITE_URL}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: section,
          item: `${SITE_URL}/categoria/${metadata.categoria === 'coding' ? 'programacion-competitiva' : 'tecnologia'}`
        },
        { '@type': 'ListItem', position: 3, name: metadata.titulo, item: canonical }
      ]
    }
  ]

  return {
    title,
    socialTitle,
    description,
    canonical,
    image,
    author,
    datePublished,
    dateModified,
    tags,
    section,
    wordCount,
    keywords,
    jsonLd
  }
}

export function setPostSeo(post) {
  if (!post) return

  const { metadata } = post
  const {
    title,
    socialTitle,
    description,
    canonical,
    image,
    author,
    datePublished,
    dateModified,
    section,
    keywords,
    jsonLd
  } = buildPostSeoData(post)

  document.title = title
  setCanonical(canonical)

  // Basic meta
  upsertMeta('meta[name="description"]', { name: 'description', content: description })
  upsertMeta('meta[name="keywords"]', { name: 'keywords', content: keywords })
  upsertMeta('meta[name="author"]', { name: 'author', content: author })
  upsertMeta('meta[name="robots"]', { name: 'robots', content: INDEX_ROBOTS })

  // Open Graph — article
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'article' })
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: socialTitle })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description })
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: image })
  upsertMeta('meta[property="og:image:width"]', { property: 'og:image:width', content: '1200' })
  upsertMeta('meta[property="og:image:height"]', { property: 'og:image:height', content: '630' })
  upsertMeta('meta[property="og:image:alt"]', {
    property: 'og:image:alt',
    content: metadata.titulo
  })
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale', content: 'es_LA' })

  // Article-specific Open Graph
  upsertMeta('meta[property="article:published_time"]', {
    property: 'article:published_time',
    content: datePublished
  })
  upsertMeta('meta[property="article:modified_time"]', {
    property: 'article:modified_time',
    content: dateModified
  })
  upsertMeta('meta[property="article:author"]', {
    property: 'article:author',
    content: AUTHOR_URL
  })
  upsertMeta('meta[property="article:section"]', {
    property: 'article:section',
    content: section
  })

  // Twitter
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' })
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: socialTitle })
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description })
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: image })
  upsertMeta('meta[name="twitter:image:alt"]', {
    name: 'twitter:image:alt',
    content: metadata.titulo
  })

  // JSON-LD — BlogPosting + BreadcrumbList (already computed in buildPostSeoData)
  setJsonLd(jsonLd)
}

export const seoConfig = {
  siteUrl: SITE_URL,
  siteName: SITE_NAME
}
