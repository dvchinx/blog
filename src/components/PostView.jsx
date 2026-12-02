import { useState, useEffect, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import { getAllPosts, findPost, getLoadedPost, loadPost } from '../utils/postsLoader'
import { getRelatedPosts } from '../utils/postQueries'
import { setPostSeo } from '../utils/seo'
import { SyntaxHighlighter, vscDarkPlus, resolveCodeLanguage } from '../utils/codeHighlighter'
import { optimizeImage } from '../utils/images'
import NewsletterForm from './NewsletterForm'
import NotFound from './NotFound'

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

function PostView() {
  const { year, month, slug } = useParams()
  const entry = findPost(year, month, slug)
  const path = entry?.metadata.path
  // main.jsx precarga el markdown en la primera visita, así que normalmente
  // el post ya está en caché y el primer render es el artículo completo.
  const post = path ? getLoadedPost(path) : null
  const [failedPath, setFailedPath] = useState(null)
  const [, setLoadedPath] = useState(null)

  useEffect(() => {
    if (!path || getLoadedPost(path)) return

    let active = true
    loadPost(year, month, slug)
      .then(() => active && setLoadedPath(path))
      .catch((err) => {
        console.error('Error loading post:', err)
        if (active) setFailedPath(path)
      })

    return () => {
      active = false
    }
  }, [path, year, month, slug])

  useEffect(() => {
    if (post) {
      setPostSeo(post)
    }
  }, [post])

  const relatedPosts = useMemo(
    () => (entry ? getRelatedPosts(getAllPosts(), entry, 3) : []),
    [entry]
  )

  // URL sin post: nginx ya respondió 404; NotFound marca la página noindex
  if (!entry) {
    return <NotFound />
  }

  if (failedPath === path) {
    return (
      <div className="error-container">
        <h2>No se pudo cargar el artículo</h2>
        <p>Revisa tu conexión y recarga la página.</p>
        <Link to="/" className="back-link">← Volver al blog</Link>
      </div>
    )
  }

  if (!post) {
    return <div className="loading">Cargando post...</div>
  }

  const categoriaSlug = post.metadata.categoria === 'coding' ? 'programacion-competitiva' : 'tecnologia'
  const categoriaLabel = post.metadata.categoria === 'coding' ? 'Programación competitiva' : 'Tecnología'

  return (
    <article className={`post-view post-view-${post.metadata.categoria || 'tech'}`}>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/">Blog</Link></li>
          <li><Link to={`/categoria/${categoriaSlug}`}>{categoriaLabel}</Link></li>
          <li aria-current="page">{post.metadata.titulo}</li>
        </ol>
      </nav>
      <Link to="/" className="back-link">← Volver al blog</Link>

      {post.metadata.imagenPortada && (
        <div className="post-cover-image">
          <img
            src={optimizeImage(post.metadata.imagenPortada)}
            alt={post.metadata.titulo}
            width="1200"
            height="360"
            fetchPriority="high"
          />
        </div>
      )}
      
      <header className="post-header">
        {post.metadata.etiquetas && post.metadata.etiquetas.length > 0 && (
          <div className="post-tags-view">
            {post.metadata.etiquetas.map((tag, index) => (
              <span key={index} className="tag-view">{tag}</span>
            ))}
          </div>
        )}
        
        <h1 className="post-title">{post.metadata.titulo}</h1>
        
        <div className="post-author-info">
          {post.metadata.fotoAutor && (
            <img
              src={post.metadata.fotoAutor}
              alt={post.metadata.nombreAutor}
              className="author-avatar"
              width="40"
              height="40"
            />
          )}
          <div className="author-details">
            <Link to="/autor/jesus-florez" className="author-name">{post.metadata.nombreAutor}</Link>
            <time className="post-date">
              {new Date(post.metadata.fecha).toLocaleDateString('es-ES', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </time>
          </div>
        </div>
      </header>

      <div className="post-content">
        <ReactMarkdown 
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeRaw]}
          components={{
            pre: ({ children }) => <>{children}</>,
            h1: (props) => <h2 {...domProps(props)} />,
            h2: (props) => <h3 {...domProps(props)} />,
            h3: (props) => <h4 {...domProps(props)} />,
            code: ({inline, className, children, ...rest}) => {
              const props = domProps(rest)
              const code = String(children).replace(/\n$/, '')
              const hasLineBreaks = code.includes('\n')
              
              // Si es inline o no tiene saltos de línea, mostrar como código inline
              if (inline || !hasLineBreaks) {
                return <code className="inline-code" {...props}>{children}</code>
              }

              // Si es bloque de código con saltos de línea, usar SyntaxHighlighter
              const language = resolveCodeLanguage(className, code)
              return (
                <SyntaxHighlighter
                  language={language}
                  style={vscDarkPlus}
                  PreTag="div"
                  customStyle={{
                    margin: '1.75rem 0',
                    padding: '1.25rem 1.5rem',
                    borderRadius: 'var(--radius)',
                    border: '1px solid #2d2d2d',
                    background: '#1e1e1e',
                    fontSize: '0.875rem',
                    lineHeight: 1.7,
                    overflowX: 'auto'
                  }}
                  codeTagProps={{
                    style: {
                      fontFamily: "'JetBrains Mono', 'Fira Code', 'Courier New', monospace"
                    }
                  }}
                  {...props}
                >
                  {code}
                </SyntaxHighlighter>
              )
            },
            a: (props) => <a {...linkProps(props)} />,
            img: (props) => <img loading="lazy" {...domProps(props)} />
          }}
        >
          {post.content}
        </ReactMarkdown>
      </div>

      <NewsletterForm
        key={post.metadata.path}
        variant="post"
        defaultCategories={[post.metadata.categoria === 'coding' ? 'coding' : 'tech']}
      />

      {relatedPosts.length > 0 && (
        <section className="related-posts" aria-label="Articulos relacionados">
          <h2 className="related-posts-title">Articulos relacionados</h2>
          <div className="related-posts-grid">
            {relatedPosts.map((relatedPost) => (
              <Link
                key={relatedPost.metadata.path}
                to={relatedPost.metadata.path}
                className="related-post-card"
              >
                {relatedPost.metadata.imagenPortada && (
                  <img
                    src={optimizeImage(relatedPost.metadata.imagenPortada)}
                    alt={relatedPost.metadata.titulo}
                    className="related-post-image"
                    loading="lazy"
                    width="300"
                    height="120"
                  />
                )}
                <div className="related-post-body">
                  <h3>{relatedPost.metadata.titulo}</h3>
                  {relatedPost.metadata.descripcion && (
                    <p>{relatedPost.metadata.descripcion}</p>
                  )}
                  <span className="related-post-date">
                    {new Date(relatedPost.metadata.fecha).toLocaleDateString('es-ES', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  )
}

export default PostView
