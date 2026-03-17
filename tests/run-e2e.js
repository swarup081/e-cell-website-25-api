const http = require('http');

const PORT = 4000; // Updated to match src/server.ts PORT
const BASE_URL = `http://localhost:${PORT}/api`;

const makeRequest = (path, method = 'GET', data = null, token = null) => {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE_URL}${path}`);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', (e) => reject(e));

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
};

const runTests = async () => {
  console.log('--- Starting API E2E Tests ---');
  let token = null;
  let blogId = null;
  let userId = null;

  const testEmail = `testuser_${Date.now()}@example.com`;
  const testPassword = 'password123';

  // Since the backend requires OTP verification to register natively,
  // you must test with an already-verified user account.
  // We will assume you have a user: test@example.com / password123
  const testEmailToUse = 'test@example.com';
  const testPasswordToUse = 'password123';

  console.log('\n[1] Ensure you have a registered user (test@example.com / password123)');
  console.log('    If not, please update the test script with your actual user credentials.');

  // 2. Login to get token
  console.log('\n[2] Logging in to get token...');
  try {
    const loginRes = await makeRequest('/auth/login', 'POST', {
      email: testEmailToUse,
      password: testPasswordToUse,
    });
    if (loginRes.status === 200 && loginRes.data.token) {
      token = loginRes.data.token;
      userId = loginRes.data.user?.id || 'unknown'; // Optional depending on your login response
      console.log('✅ Login successful, obtained token.');
    } else {
      console.error('❌ Login failed, cannot proceed with protected routes.');
      console.error(loginRes.data);
      return;
    }
  } catch (e) {
    console.error('❌ Login request failed:', e.message);
    return;
  }

  // 3. Test Unauthorized Blog Creation
  console.log('\n[3] Testing blog creation WITHOUT token (Expected: 401)');
  const unauthBlogRes = await makeRequest('/blog/createBlog', 'POST', {
    title: 'Unauthorized Blog',
    content: 'Should fail',
    writerEmail: testEmailToUse,
  });
  if (unauthBlogRes.status === 401 || unauthBlogRes.status === 403) {
    console.log('✅ Unauthorized creation blocked successfully.');
  } else {
    console.error(`❌ Expected 401/403, got ${unauthBlogRes.status}`);
  }

  // 4. Test Authorized Blog Creation
  console.log('\n[4] Testing blog creation WITH token (Expected: 201)');
  const authBlogRes = await makeRequest('/blog/createBlog', 'POST', {
    title: 'My Test Blog',
    content: 'This is an awesome blog post.',
    writerEmail: testEmailToUse,
    writerName: 'Test User'
  }, token);

  if (authBlogRes.status === 201 && authBlogRes.data.data) {
    blogId = authBlogRes.data.data.id;
    console.log(`✅ Blog created successfully. ID: ${blogId}`);
  } else {
    console.error(`❌ Blog creation failed. Status: ${authBlogRes.status}`);
    console.error(authBlogRes.data);
    return;
  }

  // 5. Test Liking the Blog (Initial Like -> increments)
  console.log('\n[5] Liking the blog...');
  const likeRes = await makeRequest(`/blog/like/${blogId}`, 'POST', null, token);
  if (likeRes.status === 200) {
    console.log('✅ Blog liked successfully.');
  } else {
    console.error(`❌ Like failed. Status: ${likeRes.status}`);
    console.error(likeRes.data);
  }

  // 6. Test Commenting on the Blog (increments commentCount)
  console.log('\n[6] Commenting on the blog...');
  const commentRes = await makeRequest(`/comment/apicomment/${blogId}`, 'POST', {
    commentAuthor: 'Test User',
    commentPic: 'http://example.com/pic.png',
    text: 'This is a great test comment!',
    userId: userId // Use the actual user ID from login if possible
  }, token);

  if (commentRes.status === 201) {
    console.log('✅ Comment created successfully.');
  } else {
    console.error(`❌ Comment creation failed. Status: ${commentRes.status}`);
    console.error(commentRes.data);
  }

  // 7. Verify Counts via GET Blog
  console.log('\n[7] Verifying like and comment counts...');
  const getBlogRes = await makeRequest(`/blog/getblogs/${blogId}`, 'GET');
  if (getBlogRes.status === 200) {
    const blogData = getBlogRes.data;
    console.log(`   Expected likes: 1 -> Actual: ${blogData.likeCount}`);
    console.log(`   Expected comments: 1 -> Actual: ${blogData.commentCount}`);
    if (blogData.likeCount === 1 && blogData.commentCount === 1) {
      console.log('✅ Counts verified successfully!');
    } else {
      console.error('❌ Counts do not match expected values.');
    }
  } else {
    console.error(`❌ Could not fetch blog. Status: ${getBlogRes.status}`);
  }

  // 8. Test Unliking the Blog (Second Like -> decrements)
  console.log('\n[8] Unliking the blog...');
  const unlikeRes = await makeRequest(`/blog/like/${blogId}`, 'POST', null, token);
  if (unlikeRes.status === 200) {
    console.log('✅ Blog unliked successfully.');
  } else {
    console.error(`❌ Unlike failed. Status: ${unlikeRes.status}`);
  }

  // 9. Verify Counts after Unlike
  console.log('\n[9] Verifying like count after unlike...');
  const getBlogResAfterUnlike = await makeRequest(`/blog/getblogs/${blogId}`, 'GET');
  if (getBlogResAfterUnlike.status === 200) {
    const blogData = getBlogResAfterUnlike.data;
    console.log(`   Expected likes: 0 -> Actual: ${blogData.likeCount}`);
    if (blogData.likeCount === 0) {
      console.log('✅ Like count decrement verified successfully!');
    } else {
      console.error('❌ Like count did not decrement correctly.');
    }
  }

  console.log('\n--- API E2E Tests Complete ---');
};

runTests();
