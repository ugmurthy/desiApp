import type { PageServerLoad } from './$types';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export interface BlogPost {
	slug: string;
	title: string;
	date: string;
	author: string;
	excerpt: string;
	readTime: number;
}

export const load: PageServerLoad = async () => {
	const blogDir = path.resolve('static/blog');
	const files = fs.readdirSync(blogDir).filter((f) => f.endsWith('.md'));

	const posts: BlogPost[] = files.map((filename) => {
		const filePath = path.join(blogDir, filename);
		const raw = fs.readFileSync(filePath, 'utf-8');
		const { data } = matter(raw);

		return {
			slug: filename.replace(/\.md$/, ''),
			title: data.title,
			date: new Date(data.date).toISOString(),
			author: data.author,
			excerpt: data.excerpt,
			readTime: data.readTime
		};
	});

	posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

	return { posts };
};
