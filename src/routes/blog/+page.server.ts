import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import type { PageServerLoad } from './$types';

export interface BlogPost {
	slug: string;
	title: string;
	date: string;
	author: string;
	excerpt: string;
	readTime: number;
}

const CACHE_TTL_MS = 60_000;
let cachedPosts: BlogPost[] | null = null;
let cacheTimestamp = 0;

export const load: PageServerLoad = async () => {
	const now = Date.now();
	if (cachedPosts && now - cacheTimestamp < CACHE_TTL_MS) {
		return { posts: cachedPosts };
	}

	const blogDir = path.resolve('static/blog');
	const files = (await readdir(blogDir)).filter((f) => f.endsWith('.md'));

	const posts: BlogPost[] = await Promise.all(
		files.map(async (filename) => {
			const filePath = path.join(blogDir, filename);
			const raw = await readFile(filePath, 'utf-8');
			const { data } = matter(raw);

			const parsed = new Date(data.date);
			const date = isNaN(parsed.getTime()) ? new Date(0).toISOString() : parsed.toISOString();

			return {
				slug: filename.replace(/\.md$/, ''),
				title: data.title,
				date,
				author: data.author,
				excerpt: data.excerpt,
				readTime: data.readTime
			};
		})
	);

	posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

	cachedPosts = posts;
	cacheTimestamp = now;

	return { posts };
};
