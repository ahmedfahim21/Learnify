ALTER TABLE "lectures" ALTER COLUMN "nptel_lesson_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "provider" text DEFAULT 'nptel' NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "term" text;--> statement-breakpoint
ALTER TABLE "lectures" ADD COLUMN "source_url" text;
--> statement-breakpoint

-- Seed the verified MIT OpenCourseWare courses. The negative ids are reserved
-- for this provider. Keep seeds hidden from older builds until the catalog sync.
INSERT INTO courses (
  id, provider, title, professor, institute, discipline_id, discipline_name,
  source_url, term, content_type, human_langs, outline_fetched_at, caption_share
) VALUES
  (-3, 'mitOcw', 'Introduction to Computer Science and Programming in Python', 'Dr. Ana Bell, Prof. Eric Grimson, Prof. John Guttag', 'Massachusetts Institute of Technology', 106, 'Computer Science and Engineering', 'https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/', 'Fall 2016', 'Web', ARRAY[]::text[], now(), 1),
  (-2, 'mitOcw', 'Introduction to Algorithms', 'Prof. Erik Demaine, Dr. Jason Ku, Prof. Justin Solomon', 'Massachusetts Institute of Technology', 106, 'Computer Science and Engineering', 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/', 'Spring 2020', 'Web', ARRAY[]::text[], now(), 1),
  (-1, 'mitOcw', 'Linear Algebra', 'Prof. Gilbert Strang', 'Massachusetts Institute of Technology', 111, 'Mathematics', 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/', 'Spring 2010', 'Web', ARRAY[]::text[], now(), 1);
--> statement-breakpoint
WITH outline(course_id, position, title, youtube_id, resource_path, caption_path) AS (VALUES
  (-3, 0, 'Lecture 1: What is Computation?', 'nykOeWgQcHM', 'resources/lecture-1-what-is-computation/', 'a746f6bc380f5e6d807ffff5f56cd877_nykOeWgQcHM.vtt'),
  (-3, 1, 'Lecture 2: Branching and Iteration', '0jljZRnHwOI', 'resources/lecture-2-branching-and-iteration/', '8a169eb715615fa0b797f83ff9d20ab8_0jljZRnHwOI.vtt'),
  (-3, 2, 'Lecture 3: String Manipulation, Guess and Check, Approximations, Bisection', 'SE4P7IVCunE', 'resources/lecture-3-string-manipulation-guess-and-check-approximations-bisection/', '6e2747d4f92152b8a5cf50493d1345d0_SE4P7IVCunE.vtt'),
  (-3, 3, 'Lecture 4: Decomposition, Abstraction, and Functions', 'MjbuarJ7SE0', 'resources/lecture-4-decomposition-abstraction-and-functions/', '89d4f8a478a957b49244641cb53d1cf8_MjbuarJ7SE0.vtt'),
  (-3, 4, 'Lecture 5: Tuples, Lists, Aliasing, Mutability, and Cloning', 'RvRKT-jXvko', 'resources/lecture-5-tuples-lists-aliasing-mutability-and-cloning/', '87450a3bb883546da3cda15e422b259f_RvRKT-jXvko.vtt'),
  (-3, 5, 'Lecture 6: Recursion and Dictionaries', 'WPSeyjX1-4s', 'resources/lecture-6-recursion-and-dictionaries/', '47cee8b93c70579083a51a57875b4107_WPSeyjX1-4s.vtt'),
  (-3, 6, 'Lecture 7: Testing, Debugging, Exceptions, and Assertions', '9H6muyZjms0', 'resources/lecture-7-testing-debugging-exceptions-and-assertions/', '6ee3c0a292f8549c97316557478ef6c6_9H6muyZjms0.vtt'),
  (-3, 7, 'Lecture 8: Object Oriented Programming', '-DP1i2ZU9gk', 'resources/lecture-8-object-oriented-programming/', '5a9c022658d65cbaab283244b3dd08f8_-DP1i2ZU9gk.vtt'),
  (-3, 8, 'Lecture 9: Python Classes and Inheritance', 'FlGjISF3l78', 'resources/lecture-9-python-classes-and-inheritance/', 'aed16ab8ac985193be54b211502f6790_FlGjISF3l78.vtt'),
  (-3, 9, 'Lecture 10: Understanding Program Efficiency, Part 1', 'o9nW0uBqvEo', 'resources/lecture-10-understanding-program-efficiency-part-1/', '72291ca1d4a355abaa116a3156379efb_o9nW0uBqvEo.vtt'),
  (-3, 10, 'Lecture 11: Understanding Program Efficiency, Part 2', '7lQXYl_L28w', 'resources/lecture-11-understanding-program-efficiency-part-2/', 'aa2f1860d51a521b8a91c8e39b3330a8_7lQXYl_L28w.vtt'),
  (-3, 11, 'Lecture 12: Searching and Sorting', '6LOwPhPDwVc', 'resources/lecture-12-searching-and-sorting/', '42d52f1c18495cef94a343364b38c7aa_6LOwPhPDwVc.vtt'),
  (-2, 0, 'Lecture 1: Algorithms and Computation', 'ZA-tUyM_y7s', 'resources/lecture-1-algorithms-and-computation/', 'dd0823c3851b5df3a7e0b447eaa76050_ZA-tUyM_y7s.vtt'),
  (-2, 1, 'Lecture 2: Data Structures and Dynamic Arrays', 'CHhwJjR0mZA', 'resources/lecture-2-data-structures-and-dynamic-arrays/', '300863d48d855d35aba4867a911faf1e_CHhwJjR0mZA.vtt'),
  (-2, 2, 'Lecture 3: Sets and Sorting', 'oS9aPzUNG-s', 'resources/lecture-3-sets-and-sorting/', '29bcfe7d3a1d5fbf8ffae177906f0992_oS9aPzUNG-s.vtt'),
  (-2, 3, 'Lecture 4: Hashing', 'Nu8YGneFCWE', 'resources/lecture-4-hashing/', '0524dcdbc4d7552385ad2721532fea49_Nu8YGneFCWE.vtt'),
  (-2, 4, 'Lecture 5: Linear Sorting', 'yndgIDO0zQQ', 'resources/lecture-5-linear-sorting/', '9f4d1039334c5bb4a3ab893f287be20f_yndgIDO0zQQ.vtt'),
  (-2, 5, 'Lecture 6: Binary Trees, Part 1', '76dhtgZt38A', 'resources/lecture-6-binary-trees-part-1/', '9dab95776c4c57548dea5bb73a627a33_76dhtgZt38A.vtt'),
  (-2, 6, 'Lecture 7: Binary Trees, Part 2: AVL', 'U1JYwHcFfso', 'resources/lecture-7-binary-trees-part-2-avl/', 'f46f688c7331563fb0c98275a7409522_U1JYwHcFfso.vtt'),
  (-2, 7, 'Lecture 8: Binary Heaps', 'Xnpo1atN-Iw', 'resources/lecture-8-binary-heaps/', 'f3fd9bea22415933b64e14488c50ce8b_Xnpo1atN-Iw.vtt'),
  (-2, 8, 'Lecture 9: Breadth-First Search', 'oFVYVzlvk9c', 'resources/lecture-9-breadth-first-search/', '45f2aafeec5e5d80b2550bf31e3b8870_oFVYVzlvk9c.vtt'),
  (-2, 9, 'Lecture 10: Depth-First Search', 'IBfWDYSffUU', 'resources/lecture-10-depth-first-search/', '8c17de3f613658b2b19081ee7fa8621b_IBfWDYSffUU.vtt'),
  (-2, 10, 'Lecture 11: Weighted Shortest Paths', '5cF5Bgv59Sc', 'resources/lecture-11-weighted-shortest-paths/', 'd78be480f5f053dd898ba61856990ff8_5cF5Bgv59Sc.vtt'),
  (-2, 11, 'Lecture 12: Bellman-Ford', 'f9cVS_URPc0', 'resources/lecture-12-bellman-ford/', 'ca5fbd6ac50d5b5e82c00753fdf60990_f9cVS_URPc0.vtt'),
  (-2, 12, 'Lecture 13: Dijkstra', 'NSHizBK9JD8', 'resources/lecture-13-dijkstra/', '5b1e2b01df0c511d8fdfc80d48023b97_NSHizBK9JD8.vtt'),
  (-2, 13, 'Lecture 14: APSP and Johnson', 'EmSmaW-ud6A', 'resources/lecture-14-apsp-and-johnson/', 'd041db8571cf55b19a1d88e5cf318daa_EmSmaW-ud6A.vtt'),
  (-2, 14, 'Lecture 15: Dynamic Programming, Part 1: SRTBOT, Fib, DAGs, Bowling', 'r4-cftqTcdI', 'resources/lecture-15-dynamic-programming-part-1-srtbot-fib-dags-bowling/', 'c38a1d6cdc8a5003b7579e0a17188bc4_r4-cftqTcdI.vtt'),
  (-2, 15, 'Lecture 16: Dynamic Programming, Part 2: LCS, LIS, Coins', 'KLBCUx1is2c', 'resources/lecture-16-dynamic-programming-part-2-lcs-lis-coins/', '14b78f44e1a3588f9f7b1a5836e0fb9c_KLBCUx1is2c.vtt'),
  (-2, 16, 'Lecture 17: Dynamic Programming, Part 3: APSP, Parens, Piano', 'TDo3r5M1LNo', 'resources/lecture-17-dynamic-programming-part-3-apsp-parens-piano/', '462b2a5f6e5250a99fff81c1d63f38c5_TDo3r5M1LNo.vtt'),
  (-2, 17, 'Lecture 18: Dynamic Programming, Part 4: Rods, Subset Sum, Pseudopolynomial', 'i9OAOk0CUQE', 'resources/lecture-18-dynamic-programming-part-4-rods-subset-sum-pseudopolynomial/', '8e32a6dd19895684b489224bc8820f1a_i9OAOk0CUQE.vtt'),
  (-2, 18, 'Lecture 19: Complexity', 'JbafQJx1CIA', 'resources/lecture-19-complexity/', 'd0bd6e42f538530783880471ab94b53f_JbafQJx1CIA.vtt'),
  (-2, 19, 'Lecture 20: Course Review', '2NMtS1ecb3o', 'resources/lecture-20-course-review/', '97d3267caa20591081d2aa1690363500_2NMtS1ecb3o.vtt'),
  (-2, 20, 'Lecture 21: Algorithms—Next Steps', '4nXw-f6NJ9s', 'resources/lecture-21-algorithms2014next-steps/', '72551ff938a456758e4997e6d06c21bc_4nXw-f6NJ9s.vtt'),
  (-1, 0, 'Lecture 1: The geometry of linear equations', 'J7DzL2_Na80', 'resources/lecture-1-the-geometry-of-linear-equations/', 'd292ec07b3ed5124ae1409dc520e61fe_J7DzL2_Na80.vtt'),
  (-1, 1, 'Lecture 2: Elimination with matrices', 'QVKj3LADCnA', 'resources/lecture-2-elimination-with-matrices/', '916308875ad0523dafbd5b656b8d4887_QVKj3LADCnA.vtt'),
  (-1, 2, 'Lecture 3: Multiplication and inverse matrices', 'FX4C-JpTFgY', 'resources/lecture-3-multiplication-and-inverse-matrices/', '7460c549d93a598f9daaba421a2ed583_FX4C-JpTFgY.vtt'),
  (-1, 3, 'Lecture 4: Factorization into A = LU', 'MsIvs_6vC38', 'resources/lecture-4-factorization-into-a-lu/', '384c13ab0cd45489a5daad41294e844d_MsIvs_6vC38.vtt'),
  (-1, 4, 'Lecture 5: Transposes, permutations, spaces R^n', 'JibVXBElKL0', 'resources/lecture-5-transposes-permutations-spaces-r-n/', 'eb5a7fe66ff6537aac15662f73d424b7_JibVXBElKL0.vtt'),
  (-1, 5, 'Lecture 6: Column space and nullspace', '8o5Cmfpeo6g', 'resources/lecture-6-column-space-and-nullspace/', 'd2cc3d5cfdeb5557b5d375f0d3b1942c_8o5Cmfpeo6g.vtt'),
  (-1, 6, 'Lecture 7: Solving Ax = 0: pivot variables, special solutions', 'VqP2tREMvt0', 'resources/lecture-7-solving-ax-0-pivot-variables-special-solutions/', '8efce52a2c215e87899fc80c5635c135_VqP2tREMvt0.vtt'),
  (-1, 7, 'Lecture 8: Solving Ax = b: row reduced form R', '9Q1q7s1jTzU', 'resources/lecture-8-solving-ax-b-row-reduced-form-r/', '4f62b189d98f56db8c0d2e3f6aa8fe80_9Q1q7s1jTzU.vtt'),
  (-1, 8, 'Lecture 9: Independence, basis, and dimension', 'yjBerM5jWsc', 'resources/lecture-9-independence-basis-and-dimension/', '27daf302ed1a5b7db2a3adde066ac72c_yjBerM5jWsc.vtt'),
  (-1, 9, 'Lecture 10: The four fundamental subspaces', 'nHlE7EgJFds', 'resources/lecture-10-the-four-fundamental-subspaces/', '954095a1191a51afa66bea4c98ed62c6_nHlE7EgJFds.vtt'),
  (-1, 10, 'Lecture 11: Matrix spaces; rank 1; small world graphs', '2IdtqGM6KWU', 'resources/lecture-11-matrix-spaces-rank-1-small-world-graphs/', '9a9378015dca557ea4bdb00ee4539e45_2IdtqGM6KWU.vtt'),
  (-1, 11, 'Lecture 12: Graphs, networks, incidence matrices', '6-wh6yvk6uc', 'resources/lecture-12-graphs-networks-incidence-matrices/', '2e90d1a5f1ba56748b1ebe0931748ced_6-wh6yvk6uc.vtt'),
  (-1, 12, 'Lecture 13: Quiz 1 review', 'l88D4r74gtM', 'resources/lecture-13-quiz-1-review/', 'd83ce5ad4dda5a28a9d90180987c3073_l88D4r74gtM.vtt'),
  (-1, 13, 'Lecture 14: Orthogonal vectors and subspaces', 'YzZUIYRCE38', 'resources/lecture-14-orthogonal-vectors-and-subspaces/', '88905561ff94510f9464c8332d4665ea_YzZUIYRCE38.vtt'),
  (-1, 14, 'Lecture 15: Projections onto subspaces', 'Y_Ac6KiQ1t0', 'resources/lecture-15-projections-onto-subspaces/', '77997176bfd25617ae5332c3791b2018_Y_Ac6KiQ1t0.vtt'),
  (-1, 15, 'Lecture 16: Projection matrices and least squares', 'osh80YCg_GM', 'resources/lecture-16-projection-matrices-and-least-squares/', '4d851fa825625d70a6ce903914e0e254_osh80YCg_GM.vtt'),
  (-1, 16, 'Lecture 17: Orthogonal matrices and Gram-Schmidt', '0MtwqhIwdrI', 'resources/lecture-17-orthogonal-matrices-and-gram-schmidt/', '75a7f53f38bc5968bce3a16f1899fb06_0MtwqhIwdrI.vtt'),
  (-1, 17, 'Lecture 18: Properties of determinants', 'srxexLishgY', 'resources/lecture-18-properties-of-determinants/', '652ef7fba85b5d9796b1060ce229357a_srxexLishgY.vtt'),
  (-1, 18, 'Lecture 19: Determinant formulas and cofactors', '23LLB9mNJvc', 'resources/lecture-19-determinant-formulas-and-cofactors/', '2ca595250df15e88a4474de4231225e9_23LLB9mNJvc.vtt'),
  (-1, 19, 'Lecture 20: Cramer''s rule, inverse matrix, and volume', 'QNpj-gOXW9M', 'resources/lecture-20-cramers-rule-inverse-matrix-and-volume/', '38a4064e60d05d8080f8e38c381f0e3e_QNpj-gOXW9M.vtt'),
  (-1, 20, 'Lecture 21: Eigenvalues and eigenvectors', 'cdZnhQjJu4I', 'resources/lecture-21-eigenvalues-and-eigenvectors/', 'cd951b4d5f165c1f9bfc1d7090be5ca2_cdZnhQjJu4I.vtt'),
  (-1, 21, 'Lecture 22: Diagonalization and powers of A', '13r9QY6cmjc', 'resources/lecture-22-diagonalization-and-powers-of-a/', 'fb70eb23877f533b968d54c1f7aabbaf_13r9QY6cmjc.vtt'),
  (-1, 22, 'Lecture 23: Differential equations and exp(At)', 'IZqwi0wJovM', 'resources/lecture-23-differential-equations-and-exp-at/', '1e56330d30c0544c8975cc1854b39e26_IZqwi0wJovM.vtt'),
  (-1, 23, 'Lecture 24: Markov matrices; fourier series', 'lGGDIGizcQ0', 'resources/lecture-24-markov-matrices-fourier-series/', 'a2a4a6c5ca1c5d9b86838b3fae2f59c2_lGGDIGizcQ0.vtt'),
  (-1, 24, 'Lecture 25: Symmetric matrices and positive definiteness', 'UCc9q_cAhho', 'resources/lecture-25-symmetric-matrices-and-positive-definiteness/', 'd214493a108e579197046fc5ba152510_UCc9q_cAhho.vtt'),
  (-1, 25, 'Lecture 26: Complex matrices; fast fourier transform', 'M0Sa8fLOajA', 'resources/lecture-26-complex-matrices-fast-fourier-transform/', 'a17ec61b39b35271bd193e3c5ca75dd3_M0Sa8fLOajA.vtt'),
  (-1, 26, 'Lecture 27: Positive definite matrices and minima', 'vF7eyJ2g3kU', 'resources/lecture-27-positive-definite-matrices-and-minima/', '127da99534835688a4fb80da0ef2bd33_vF7eyJ2g3kU.vtt'),
  (-1, 27, 'Lecture 28: Similar matrices and Jordan form', 'TSdXJw83kyA', 'resources/lecture-28-similar-matrices-and-jordan-form/', 'fa52863f73125e2c95dabdb7650bdb19_TSdXJw83kyA.vtt'),
  (-1, 28, 'Lecture 29: Singular value decomposition', 'TX_vooSnhm8', 'resources/lecture-29-singular-value-decomposition/', 'a0ca026f1d605a1f8ad6d449dcf7321b_TX_vooSnhm8.vtt'),
  (-1, 29, 'Lecture 30: Linear transformations and their matrices', 'Ts3o2I8_Mxc', 'resources/lecture-30-linear-transformations-and-their-matrices/', '5d25a6a498dc5be09e4e77fe6a2576fc_Ts3o2I8_Mxc.vtt'),
  (-1, 30, 'Lecture 31: Change of basis; image compression', '0h43aV4aH7I', 'resources/lecture-31-change-of-basis-image-compression/', 'b7f6284f580b5b2ab93c883ba6304e68_0h43aV4aH7I.vtt'),
  (-1, 31, 'Lecture 32: Quiz 3 review', 'HgC1l_6ySkc', 'resources/lecture-32-quiz-3-review/', '72f95321fb8751da9b131488417f2693_HgC1l_6ySkc.vtt'),
  (-1, 32, 'Lecture 33: Left and right inverses; pseudoinverse', 'Go2aLo7ZOlU', 'resources/lecture-33-left-and-right-inverses-pseudoinverse/', '533728ff426056c7b9852c5111c7d497_Go2aLo7ZOlU.vtt'),
  (-1, 33, 'Lecture 34: Final course review', 'RWvi4Vx4CDc', 'resources/lecture-34-final-course-review/', 'c62f9f48bd4d526dabbd814f82dfae52_RWvi4Vx4CDc.vtt')
)
INSERT INTO lectures (course_id, position, unit_name, title, youtube_id, source_url, vtt_refs)
SELECT
  outline.course_id, outline.position, 'Lecture videos', outline.title, outline.youtube_id,
  courses.source_url || outline.resource_path,
  jsonb_build_object('English', courses.source_url || outline.caption_path)
FROM outline JOIN courses ON courses.id = outline.course_id;
