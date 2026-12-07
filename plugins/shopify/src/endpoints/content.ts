/**
 * The store's blogs and their posts, created and changed.
 */

import { defineEndpoint } from "initiative-plugin-sdk/manifest";

import { ARTICLE, ARTICLE_IDENTITY, BLOG, BLOG_IDENTITY, BODY_IN, ID_OUT, param, TAGS_IN, text, TITLE_IN } from "../vocabulary.js";
import { given, graphql, needs, NEEDS, NEEDS_ID, PER_ACTOR, PUBLIC_WRITE, WRITE_ERRORS } from "./support.js";

const BLOG_OUT = { blog_id: ID_OUT(text("Blog", "Blog", "Blog", "Blog")) };
const POST_OUT = { post_id: ID_OUT(text("Post", "Beitrag", "Entrada", "Article")) };

export const createBlog = defineEndpoint({
  direction: "write",
  label: text("Create a blog", "Blog anlegen", "Crear un blog", "Créer un blog"),
  description: text("Creates a blog in the store.", "Legt einen Blog im Shop an.", "Crea un blog en la tienda.", "Crée un blog dans la boutique."),
  group: "content",
  ...PUBLIC_WRITE,
  params: { title: { ...TITLE_IN.title, required: true } },
  returns: BLOG_OUT,
  identity: BLOG_IDENTITY,
  request: graphql(
    `mutation ($blog: BlogCreateInput!) { blogCreate(blog: $blog) { blog { id } userErrors { field message } } }`,
    `{"blog": {"title": params.title}}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS("title", "title-required")),
  map: `{"blog_id": response.body.data.blogCreate.blog.id}`,
});

export const updateBlog = defineEndpoint({
  direction: "write",
  label: text("Rename a blog", "Blog umbenennen", "Renombrar un blog", "Renommer un blog"),
  description: text("Changes a blog's title.", "Ändert den Titel eines Blogs.", "Cambia el título de un blog.", "Modifie le titre d'un blog."),
  group: "content",
  ...PUBLIC_WRITE,
  params: { blog_id: { ...BLOG.blog_id, required: true }, title: { ...TITLE_IN.title, required: true } },
  returns: BLOG_OUT,
  identity: BLOG_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $blog: BlogUpdateInput!) { blogUpdate(id: $id, blog: $blog) { blog { id } userErrors { field message } } }`,
    `{"id": params.blog_id, "blog": {"title": params.title}}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("blog_id", "Blog", "blog-required"), NEEDS("title", "title-required")),
  map: `{"blog_id": response.body.data.blogUpdate.blog.id}`,
});

const POST_PARAMS = {
  ...BODY_IN,
  summary: param("string", text("Summary", "Zusammenfassung", "Resumen", "Résumé")),
  image_url: param("url", text("Image address", "Bildadresse", "Dirección de la imagen", "Adresse de l'image")),
  image_alt: param("string", text("Alternative text", "Alternativtext", "Texto alternativo", "Texte alternatif")),
  ...TAGS_IN,
  published: param("bool", text("Published", "Veröffentlicht", "Publicada", "Publié")),
};

/** A post's fields from the call, each changed only when given. */
const POST_INPUT = `$merge([
  ${given({ title: "params.title", body: "params.body", summary: "params.summary", tags: "params.tags ? [params.tags]" })},
  $type(params.published) = "boolean" ? {"isPublished": params.published} : {},
  params.image_url ? {"image": $merge([{"url": params.image_url}, ${given({ altText: "params.image_alt" })}])} : {}
])`;

export const createPost = defineEndpoint({
  direction: "write",
  label: text("Write a blog post", "Blogbeitrag schreiben", "Escribir una entrada", "Écrire un article"),
  description: text(
    "Creates a post in a blog, under the author's name given, as a draft unless published.",
    "Legt einen Beitrag in einem Blog an, unter dem angegebenen Autorennamen, als Entwurf, wenn nicht veröffentlicht.",
    "Crea una entrada en un blog, con el nombre de autor indicado, como borrador salvo que se publique.",
    "Crée un article dans un blog, sous le nom d'auteur donné, en brouillon sauf s'il est publié."
  ),
  group: "content",
  ...PUBLIC_WRITE,
  params: {
    blog_id: { ...BLOG.blog_id, required: true },
    title: { ...TITLE_IN.title, required: true },
    author: param("string", text("Author", "Autor", "Autor", "Auteur"), { required: true }),
    ...POST_PARAMS,
  },
  returns: POST_OUT,
  identity: ARTICLE_IDENTITY,
  request: graphql(
    `mutation ($article: ArticleCreateInput!) { articleCreate(article: $article) { article { id } userErrors { field message } } }`,
    `{"article": $merge([
      {"blogId": params.blog_id, "author": {"name": params.author}, "isPublished": false},
      ${POST_INPUT}
    ])}`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    NEEDS_ID("blog_id", "Blog", "blog-required"),
    NEEDS("title", "title-required"),
    NEEDS("author", "author-required")
  ),
  map: `{"post_id": response.body.data.articleCreate.article.id}`,
});

export const updatePost = defineEndpoint({
  direction: "write",
  label: text("Change a blog post", "Blogbeitrag ändern", "Cambiar una entrada", "Modifier un article"),
  description: text(
    "Changes a post's title, body, summary, image, tags or whether it is published, leaving what is not given.",
    "Ändert Titel, Text, Zusammenfassung, Bild, Tags eines Beitrags oder ob er veröffentlicht ist, und lässt, was nicht angegeben ist.",
    "Cambia el título, el cuerpo, el resumen, la imagen, las etiquetas de una entrada o si está publicada, y deja lo que no se indica.",
    "Modifie le titre, le corps, le résumé, l'image, les étiquettes d'un article ou s'il est publié, sans toucher au reste."
  ),
  group: "content",
  ...PUBLIC_WRITE,
  params: { blog_id: { ...BLOG.blog_id }, post_id: { ...ARTICLE.post_id, required: true }, ...TITLE_IN, ...POST_PARAMS },
  returns: POST_OUT,
  identity: ARTICLE_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $article: ArticleUpdateInput!) { articleUpdate(id: $id, article: $article) { article { id } userErrors { field message } } }`,
    `{"id": params.post_id, "article": ${POST_INPUT}}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("post_id", "Article", "post-required")),
  map: `{"post_id": response.body.data.articleUpdate.article.id}`,
});
