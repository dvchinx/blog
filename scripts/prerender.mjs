/**
 * Build-time prerendering: generates static HTML (real title, meta tags,
 * JSON-LD and article body) for every route, so crawlers that don't execute
 * JavaScript (GPTBot, ClaudeBot, PerplexityBot, Google's first crawl pass)
 * see real content instead of the empty CSR shell.
 *
 * React still mounts on top of this via ReactDOM.createRoot(...).render(...)
 * (not hydrateRoot), so it simply replaces the DOM on load for real browsers
 * — no hydration-mismatch risk.
 */
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import { SyntaxHighlighter, vscDarkPlus, resolveCodeLanguage } from '../src/utils/codeHighlighter.js'
import { getRelatedPosts } from '../src/utils/postQueries.js'
import { optimizeImage } from '../src/utils/images.js'
import { loadAllPosts } from './lib/posts.mjs'
import {
  buildPostSeoData,
  CATEGORY_INFO,
  SITE_URL,
  SITE_NAME,
  AUTHOR_URL,
  DEFAULT_OG_IMAGE,
  NOT_FOUND_TITLE,
  NOT_FOUND_DESCRIPTION,
  PRIVACY_TITLE,
  PRIVACY_DESCRIPTION
} from '../src/utils/seo.js'
import { PRIVACY_SECTIONS, PRIVACY_UPDATED_AT } from '../src/utils/privacyPolicy.js'

const e = React.createElement
const repoRoot = process.cwd()
const distDir = path.join(repoRoot, 'dist')
const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
const manifestDir = path.join(distDir, '.vite')
const manifest = JSON.parse(fs.readFileSync(path.join(manifestDir, 'manifest.json'), 'utf8'))

// ─── Load all posts (same parser as the Vite plugin) ─────────────────────────

const posts = loadAllPosts()

// ─── Chunk preloading ────────────────────────────────────────────────────────

function chunkFiles(key, seen = new Set()) {
  const chunk = manifest[key]
  if (!chunk || seen.has(key)) return []
  seen.add(key)
  return [chunk.file, ...(chunk.imports || []).flatMap((importKey) => chunkFiles(importKey, seen))]
}

const initialChunks = new Set(chunkFiles('index.html'))

/**
 * An article needs the lazy PostView chunk and its own markdown chunk before
 * React can mount. Without these hints the browser only discovers them after
 * running the main bundle — one extra round trip on every landing from Google.
 */
function articlePreloads(post) {
  const files = [
    ...chunkFiles('src/components/PostView.jsx'),
    ...chunkFiles(`src/posts${post.metadata.path}.md`)
  ]
  return [...new Set(files)]
    .filter((file) => !initialChunks.has(file))
    .map((file) => `    <link rel="modulepreload" crossorigin href="/${file}">`)
    .join('\n')
}

// ─── HTML string helpers ──────────────────────────────────────────────────────

function escapeHtml(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(str = '') {
  return escapeHtml(str).replace(/"/g, '&quot;')
}

function setTagContent(html, attrMatch, content) {
  const tagRe = new RegExp(`<meta[^>]*${attrMatch}[^>]*>`, 'i')
  const match = html.match(tagRe)
  if (!match) return html
  const newTag = match[0].replace(/content="[^"]*"/, `content="${escapeAttr(content)}"`)
  return html.replace(match[0], newTag)
}

function applyHead(html, seo) {
  let out = html
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(seo.title)}</title>`)
  out = out.replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeAttr(seo.canonical)}" />`)
  out = setTagContent(out, 'name="description"', seo.description)
  if (seo.keywords) out = setTagContent(out, 'name="keywords"', seo.keywords)
  out = setTagContent(out, 'property="og:type"', seo.ogType || 'website')
  out = setTagContent(out, 'property="og:title"', seo.socialTitle || seo.title)
  out = setTagContent(out, 'property="og:description"', seo.description)
  out = setTagContent(out, 'property="og:url"', seo.canonical)
  out = setTagContent(out, 'property="og:image"', seo.image || DEFAULT_OG_IMAGE)
  out = setTagContent(out, 'name="twitter:title"', seo.socialTitle || seo.title)
  out = setTagContent(out, 'name="twitter:description"', seo.description)
  out = setTagContent(out, 'name="twitter:image"', seo.image || DEFAULT_OG_IMAGE)

  const extraTags = (seo.extraMeta || [])
    .map((tag) => `    <meta property="${tag.property}" content="${escapeAttr(tag.content)}" />`)
    .join('\n')

  if (extraTags) {
    out = out.replace('</head>', `${extraTags}\n  </head>`)
  }

  // A 404 carries no canonical and no structured data — either one would
  // invite Google to index it as a duplicate of a real page.
  if (seo.noindex) {
    out = setTagContent(out, 'name="robots"', 'noindex, follow')
    out = out.replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '')
    out = out.replace(/\s*<script type="application\/ld\+json" id="seo-json-ld">[\s\S]*?<\/script>/, '')
    return out
  }

  out = out.replace(
    /<script type="application\/ld\+json" id="seo-json-ld">[\s\S]*?<\/script>/,
    `<script type="application/ld+json" id="seo-json-ld">\n      ${JSON.stringify(seo.jsonLd)}\n    </script>`
  )

  return out
}

function setRootContent(html, bodyHtml) {
  return html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`)
}

/**
 * Writes each route as a flat `<ruta>.html` file — never `<ruta>/index.html`.
 * A directory would make nginx 301 the canonical URL to its trailing-slash
 * variant, which Google reports as "Página con redirección" and refuses to
 * index. nginx resolves these via `try_files $uri $uri.html`.
 */
function writePage(routePath, html) {
  if (routePath === '/') {
    fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8')
    return
  }

  const filePath = path.join(distDir, `${routePath.replace(/^\//, '')}.html`)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, html, 'utf8')
}

// ─── Markdown → static article HTML (mirrors PostView's renderer) ───────────

// react-markdown pasa el nodo hast como prop `node`: no debe llegar al HTML
function domProps(props) {
  const rest = { ...props }
  delete rest.node
  return rest
}

// Solo los enlaces a otros sitios abren pestaña nueva; los internos y las
// anclas navegan en la misma, como cualquier enlace del blog.
function linkProps(props) {
  const rest = domProps(props)
  const external = /^https?:\/\//.test(rest.href || '') && !rest.href.startsWith('https://blog.jesusflorez.cloud/')
  return external ? { ...rest, target: '_blank', rel: 'noopener noreferrer' } : rest
}

function renderArticleHtml(markdown) {
  const components = {
    pre: (props) => e(React.Fragment, null, props.children),
    h1: (props) => e('h2', domProps(props)),
    h2: (props) => e('h3', domProps(props)),
    h3: (props) => e('h4', domProps(props)),
    code: ({ inline, className, children }) => {
      const code = String(children).replace(/\n$/, '')
      const hasLineBreaks = code.includes('\n')
      if (inline || !hasLineBreaks) {
        return e('code', { className: 'inline-code' }, code)
      }
      const language = resolveCodeLanguage(className, code)
      return e(
        SyntaxHighlighter,
        { language, style: vscDarkPlus, PreTag: 'div' },
        code
      )
    },
    a: (props) => e('a', linkProps(props)),
    img: (props) => e('img', { ...domProps(props), loading: 'lazy' })
  }

  return renderToStaticMarkup(
    e(ReactMarkdown, { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeRaw], components }, markdown)
  )
}

function formatDate(dateStr) {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })
}

// ─── Post cards (reused for home / category listings) ────────────────────────

// The first row is above the fold: loading it lazily would delay the LCP.
// Mirrors the `loading`/`fetchPriority` logic in PostList.jsx.
function renderPostCard(post, index) {
  const { metadata } = post
  const categoria = metadata.categoria || 'tech'
  const loading = index < 3 ? 'eager' : 'lazy'
  const priority = index === 0 ? ' fetchpriority="high"' : ''
  const image = metadata.imagenPortada
    ? `<div class="post-card-image"><img src="${escapeAttr(optimizeImage(metadata.imagenPortada))}" alt="${escapeAttr(metadata.titulo)}" loading="${loading}"${priority} width="400" height="200" /></div>`
    : ''
  const tags = Array.isArray(metadata.etiquetas) && metadata.etiquetas.length
    ? `<div class="post-tags">${metadata.etiquetas.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>`
    : ''
  const description = metadata.descripcion
    ? `<p class="post-description">${escapeHtml(metadata.descripcion)}</p>`
    : ''

  return `<a href="${metadata.path}" class="post-card post-card-${categoria}">
    ${image}
    <div class="post-card-content">
      ${tags}
      <h3 class="post-title">${escapeHtml(metadata.titulo)}</h3>
      ${description}
      <div class="post-meta">
        <span class="post-author">${escapeHtml(metadata.nombreAutor || '')}</span>
        <span class="post-date-separator">•</span>
        <span class="post-date">${formatDate(metadata.fecha)}</span>
      </div>
    </div>
  </a>`
}

function renderPostGrid(list) {
  return `<div class="posts-grid">${list.map(renderPostCard).join('\n')}</div>`
}

// ─── Page builders ─────────────────────────────────────────────────────────

function buildHomePage() {
  const title = `${SITE_NAME} | Programación competitiva y tecnología`
  const description = 'Artículos sobre programación competitiva, ICPC, CCPL, Python, Java y tecnología para LATAM.'
  const canonical = `${SITE_URL}/`

  const seo = {
    title,
    description,
    canonical,
    image: DEFAULT_OG_IMAGE,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      description,
      url: canonical,
      inLanguage: 'es',
      publisher: { '@type': 'Person', name: 'Jesús Flórez', url: AUTHOR_URL }
    }
  }

  const body = `<div class="post-list-container">
    <div class="search-section"><h1>Programación competitiva y tecnología</h1></div>
    ${renderPostGrid(posts)}
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage('/', html)
}

function buildCategoryPage(code) {
  const info = CATEGORY_INFO[code]
  const canonical = `${SITE_URL}/categoria/${info.slug}`
  const list = posts.filter((p) => p.metadata.categoria === code)

  const seo = {
    title: info.title,
    description: info.description,
    canonical,
    image: DEFAULT_OG_IMAGE,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: info.title,
        description: info.description,
        url: canonical,
        isPartOf: { '@type': 'Blog', name: SITE_NAME, url: `${SITE_URL}/` }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Blog', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: info.label, item: canonical }
        ]
      }
    ]
  }

  const body = `<div class="post-list-container">
    <div class="search-section"><h1>${escapeHtml(info.label)}</h1></div>
    ${renderPostGrid(list)}
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage(`/categoria/${info.slug}`, html)
}

function buildAuthorPage() {
  const title = `Jesús Flórez | ${SITE_NAME}`
  const description = 'Jesús Flórez — desarrollador de software y autor del blog, especializado en programación competitiva y tecnología para LATAM.'
  const canonical = `${SITE_URL}/autor/jesus-florez`
  const authorPosts = posts.filter((p) => p.metadata.nombreAutor === 'Jesús Flórez')

  const seo = {
    title,
    description,
    canonical,
    image: `${SITE_URL}/authors/jesus-florez.jpeg`,
    ogType: 'profile',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: canonical,
      mainEntity: {
        '@type': 'Person',
        name: 'Jesús Flórez',
        url: AUTHOR_URL,
        image: `${SITE_URL}/authors/jesus-florez.jpeg`,
        jobTitle: 'Desarrollador de software',
        sameAs: ['https://github.com/dvchinx', 'https://www.linkedin.com/in/dvchinx/', AUTHOR_URL]
      }
    }
  }

  const body = `<div class="author-page">
    <header class="author-header">
      <img src="/authors/jesus-florez.jpeg" alt="Jesús Flórez" class="author-photo" width="96" height="96" />
      <div>
        <h1>Jesús Flórez</h1>
        <p class="author-bio">${escapeHtml(description)}</p>
      </div>
    </header>
    <section class="author-posts">
      <h2>Artículos publicados</h2>
      <ul class="author-posts-list">
        ${authorPosts.map((p) => `<li><a href="${p.metadata.path}">${escapeHtml(p.metadata.titulo)}</a></li>`).join('\n')}
      </ul>
    </section>
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage('/autor/jesus-florez', html)
}

/**
 * Static 404 body, served by nginx via `error_page 404 /404.html` with a real
 * 404 status. Mirrors src/components/NotFound.jsx.
 */
function buildNotFoundPage() {
  const seo = {
    title: NOT_FOUND_TITLE,
    description: NOT_FOUND_DESCRIPTION,
    image: DEFAULT_OG_IMAGE,
    noindex: true
  }

  const body = `<div class="not-found-page">
    <p class="not-found-code">404</p>
    <h1>Esta página no existe</h1>
    <p class="not-found-message">El enlace que seguiste está roto o el artículo cambió de dirección. Puedes volver al inicio o buscar lo que necesitas entre los artículos publicados.</p>
    <div class="not-found-actions">
      <a href="/">← Volver al blog</a>
      <a href="/categoria/tecnologia">Tecnología</a>
      <a href="/categoria/programacion-competitiva">Programación Competitiva</a>
    </div>
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage('/404', html)
}

/**
 * Newsletter pages are reached only through personal links (?token=...).
 * They must exist as files so nginx answers 200 instead of 404, but they carry
 * nothing worth indexing: React fills them in on load.
 */
function buildNewsletterPage(routePath, title, description) {
  const seo = {
    title: `${title} | ${SITE_NAME}`,
    description,
    image: DEFAULT_OG_IMAGE,
    noindex: true
  }

  const body = `<div class="newsletter-page">
    <h1>${escapeHtml(title)}</h1>
    <p class="newsletter-text">Cargando…</p>
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage(routePath, html)
}

function buildPrivacyPage() {
  const canonical = `${SITE_URL}/privacidad`
  const seo = {
    title: `${PRIVACY_TITLE} | ${SITE_NAME}`,
    description: PRIVACY_DESCRIPTION,
    canonical,
    image: DEFAULT_OG_IMAGE,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: PRIVACY_TITLE,
      description: PRIVACY_DESCRIPTION,
      url: canonical,
      inLanguage: 'es'
    }
  }

  const sections = PRIVACY_SECTIONS.map((section) => `<section>
      <h2>${escapeHtml(section.title)}</h2>
      ${section.paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join('\n      ')}
    </section>`).join('\n    ')

  const body = `<div class="newsletter-page privacy-page">
    <a href="/" class="back-link">← Volver al blog</a>
    <h1>Política de tratamiento de datos personales</h1>
    <p class="privacy-updated">Última actualización: ${escapeHtml(PRIVACY_UPDATED_AT)}</p>
    ${sections}
  </div>`

  const html = setRootContent(applyHead(template, seo), body)
  writePage('/privacidad', html)
}

function buildPostPage(post) {
  const seoData = buildPostSeoData(post)
  const { metadata, content } = post
  const categoria = metadata.categoria || 'tech'
  const categoriaSlug = categoria === 'coding' ? 'programacion-competitiva' : 'tecnologia'

  const seo = {
    title: seoData.title,
    socialTitle: seoData.socialTitle,
    description: seoData.description,
    canonical: seoData.canonical,
    image: seoData.image,
    ogType: 'article',
    keywords: seoData.keywords,
    jsonLd: seoData.jsonLd,
    extraMeta: [
      { property: 'article:published_time', content: seoData.datePublished },
      { property: 'article:modified_time', content: seoData.dateModified },
      { property: 'article:author', content: AUTHOR_URL },
      { property: 'article:section', content: seoData.section }
    ]
  }

  const cover = metadata.imagenPortada
    ? `<div class="post-cover-image"><img src="${escapeAttr(optimizeImage(metadata.imagenPortada))}" alt="${escapeAttr(metadata.titulo)}" width="1200" height="360" fetchpriority="high" /></div>`
    : ''

  const tags = Array.isArray(metadata.etiquetas) && metadata.etiquetas.length
    ? `<div class="post-tags-view">${metadata.etiquetas.map((t) => `<span class="tag-view">${escapeHtml(t)}</span>`).join('')}</div>`
    : ''

  const avatar = metadata.fotoAutor
    ? `<img src="${escapeAttr(metadata.fotoAutor)}" alt="${escapeAttr(metadata.nombreAutor)}" class="author-avatar" width="40" height="40" />`
    : ''

  const related = getRelatedPosts(posts, post, 3)
  const relatedHtml = related.length
    ? `<section class="related-posts" aria-label="Articulos relacionados">
        <h2 class="related-posts-title">Articulos relacionados</h2>
        <div class="related-posts-grid">
          ${related.map((r) => `<a href="${r.metadata.path}" class="related-post-card">
            ${r.metadata.imagenPortada ? `<img src="${escapeAttr(optimizeImage(r.metadata.imagenPortada))}" alt="${escapeAttr(r.metadata.titulo)}" class="related-post-image" loading="lazy" width="300" height="120" />` : ''}
            <div class="related-post-body">
              <h3>${escapeHtml(r.metadata.titulo)}</h3>
              ${r.metadata.descripcion ? `<p>${escapeHtml(r.metadata.descripcion)}</p>` : ''}
            </div>
          </a>`).join('\n')}
        </div>
      </section>`
    : ''

  const body = `<article class="post-view post-view-${categoria}">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><a href="/">Blog</a></li>
        <li><a href="/categoria/${categoriaSlug}">${seoData.section}</a></li>
        <li aria-current="page">${escapeHtml(metadata.titulo)}</li>
      </ol>
    </nav>
    <a href="/" class="back-link">← Volver al blog</a>
    ${cover}
    <header class="post-header">
      ${tags}
      <h1 class="post-title">${escapeHtml(metadata.titulo)}</h1>
      <div class="post-author-info">
        ${avatar}
        <div class="author-details">
          <a href="/autor/jesus-florez" class="author-name">${escapeHtml(metadata.nombreAutor || '')}</a>
          <time class="post-date">${formatDate(metadata.fecha)}</time>
        </div>
      </div>
    </header>
    <div class="post-content">${renderArticleHtml(content)}</div>
    ${relatedHtml}
  </article>`

  const head = applyHead(template, seo).replace('</head>', `${articlePreloads(post)}\n  </head>`)
  const html = setRootContent(head, body)
  writePage(metadata.path, html)
}

// ─── Run ──────────────────────────────────────────────────────────────────────

buildHomePage()
buildCategoryPage('tech')
buildCategoryPage('coding')
buildAuthorPage()
buildNotFoundPage()
buildPrivacyPage()
buildNewsletterPage('/newsletter/confirmar', 'Confirmar suscripción', 'Confirma tu suscripción al resumen semanal del blog.')
buildNewsletterPage('/newsletter/preferencias', 'Preferencias del newsletter', 'Cambia las categorías de tu suscripción o date de baja.')
for (const post of posts) buildPostPage(post)

fs.rmSync(manifestDir, { recursive: true, force: true })

console.log(`✅  prerendered ${posts.length} posts + home + 2 category pages + author page + privacy + 2 newsletter pages + 404`)
