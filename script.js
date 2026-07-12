(function () {
  'use strict';

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => {
        if (key === 'class') node.className = attrs[key];
        else if (key === 'text') node.textContent = attrs[key];
        else node.setAttribute(key, attrs[key]);
      });
    }
    (children || []).forEach((child) => {
      if (child) node.appendChild(child);
    });
    return node;
  }

  function buildNavList(c, isMobile) {
    const ul = document.createElement('ul');
    ul.className = isMobile ? 'nav-links-mobile' : 'nav-links';
    c.nav.forEach((link) => {
      const li = document.createElement('li');
      const a = el('a', { href: link.href, text: link.label });
      li.appendChild(a);
      ul.appendChild(li);
    });
    return ul;
  }

  function renderNav(c) {
    const desktopList = document.getElementById('navLinksDesktop');
    const mobileList = document.getElementById('navLinksMobile');
    desktopList.replaceWith(buildNavList(c, false));
    mobileList.replaceWith(buildNavList(c, true));
    // re-fetch since we replaced the nodes; give them their ids back
    document.querySelector('.nav-desktop .nav-links').id = 'navLinksDesktop';
    document.querySelector('.nav-mobile .nav-links-mobile').id = 'navLinksMobile';

    ['navCtaDesktop', 'navCtaMobile'].forEach((id) => {
      const a = document.getElementById(id);
      a.href = c.calendlyUrl;
      a.textContent = c.navCtaLabel;
    });
  }

  function renderHero(c) {
    document.getElementById('heroEyebrow').textContent = c.hero.eyebrow;
    const title = document.getElementById('heroTitle');
    title.innerHTML = '';
    c.hero.titleLines.forEach((line, i) => {
      if (i > 0) title.appendChild(document.createElement('br'));
      title.appendChild(document.createTextNode(line));
    });
    document.getElementById('heroSubtitle').textContent = c.hero.subtitle;

    const ctaPrimary = document.getElementById('heroCtaPrimary');
    ctaPrimary.href = c.calendlyUrl;
    ctaPrimary.textContent = c.hero.ctaPrimary;

    document.getElementById('heroCtaSecondary').textContent = c.hero.ctaSecondary;

    const heroImg = document.getElementById('heroImg');
    heroImg.src = c.hero.imgSrc;
    heroImg.alt = c.hero.imgAlt;
  }

  function renderZaKoga(c) {
    document.getElementById('zaKogaEyebrow').textContent = c.zaKoga.eyebrow;
    document.getElementById('zaKogaHeading').textContent = c.zaKoga.heading;

    const container = document.getElementById('audiences');
    c.zaKoga.audiences.forEach((aud) => {
      const points = aud.points.map((point) =>
        el('div', { class: 'audience-point' }, [
          el('p', { class: 'label', text: point.label }),
          el('p', { class: 'desc', text: point.desc })
        ])
      );
      container.appendChild(
        el('div', { class: 'audience-card' }, [
          el('h3', { text: aud.title }),
          el('p', { class: 'subtitle', text: aud.subtitle }),
          ...points
        ])
      );
    });
  }

  function renderPristop(c) {
    document.getElementById('pristopEyebrow').textContent = c.pristop.eyebrow;
    document.getElementById('pristopHeading').textContent = c.pristop.heading;

    const container = document.getElementById('pillars');
    c.pristop.pillars.forEach((p) => {
      container.appendChild(
        el('div', { class: 'pillar' }, [
          el('span', { class: 'num', text: p.num }),
          el('h3', { text: p.title }),
          el('p', { text: p.desc })
        ])
      );
    });
  }

  function buildIncludesList(items) {
    const ul = document.createElement('ul');
    items.forEach((item) => {
      ul.appendChild(el('li', { text: item }));
    });
    return ul;
  }

  function renderProgrami(c) {
    const p = c.programi;
    document.getElementById('programiEyebrow').textContent = p.eyebrow;
    document.getElementById('programiHeading').textContent = p.heading;
    document.getElementById('b2cHeading').textContent = p.b2cHeading;
    document.getElementById('founderNote').textContent = p.founderNote;
    document.getElementById('vatNote').textContent = p.vatNote;
    document.getElementById('b2bHeading').textContent = p.b2bHeading;
    document.getElementById('b2bNote').textContent = p.b2bNote;

    const b2cContainer = document.getElementById('b2cPrograms');
    p.b2cPrograms.forEach((prog) => {
      const children = [
        el('h4', { text: prog.name }),
        el('p', { class: 'meta', text: prog.meta })
      ];

      if (prog.hasDiscount) {
        children.push(el('p', { class: 'regular-price', text: `${p.regularPricePrefix} ${prog.regularPrice}` }));
        children.push(el('p', { class: 'price', text: prog.price }));
        children.push(el('p', { class: 'discount-note', text: p.discountNote }));
      } else if (prog.isFree) {
        children.push(el('p', { class: 'price price-only', text: prog.price }));
      }

      children.push(el('p', { class: 'label', text: p.forWhomLabel }));
      children.push(el('p', { class: 'body-text', text: prog.forWhom }));
      children.push(el('p', { class: 'label', text: p.includesLabel }));
      children.push(buildIncludesList(prog.includes));
      children.push(el('p', { class: 'label', text: p.outcomeLabel }));
      children.push(el('p', { class: 'body-text outcome', text: prog.outcome }));
      children.push(el('a', { class: 'card-cta', href: c.calendlyUrl, target: '_blank', rel: 'noopener', text: prog.cta }));

      b2cContainer.appendChild(el('div', { class: 'program-card' }, children));
    });

    const b2bContainer = document.getElementById('b2bPrograms');
    p.b2bPrograms.forEach((prog) => {
      const children = [
        el('h4', { text: prog.name }),
        el('p', { class: 'meta', text: prog.meta }),
        el('p', { class: 'b2b-price', text: p.b2bPriceLabel }),
        el('p', { class: 'label', text: p.forWhomLabel }),
        el('p', { class: 'body-text', text: prog.forWhom }),
        el('p', { class: 'label', text: p.includesLabel }),
        buildIncludesList(prog.includes),
        el('p', { class: 'label', text: p.outcomeLabel }),
        el('p', { class: 'body-text outcome', text: prog.outcome }),
        el('a', { class: 'card-cta card-cta-solid', href: c.calendlyUrl, target: '_blank', rel: 'noopener', text: p.b2bCta })
      ];
      b2bContainer.appendChild(el('div', { class: 'program-card b2b-card' }, children));
    });
  }

  function renderOMeni(c) {
    document.getElementById('oMeniEyebrow').textContent = c.oMeni.eyebrow;
    document.getElementById('oMeniHeading').textContent = c.oMeni.heading;

    const paragraphContainer = document.getElementById('oMeniParagraphs');
    c.oMeni.paragraphs.forEach((text) => {
      paragraphContainer.appendChild(el('p', { text }));
    });

    const img = document.getElementById('oMeniImg');
    img.src = c.oMeni.imgSrc;
    img.alt = c.oMeni.imgAlt;

    const credentials = document.getElementById('credentials');
    c.oMeni.credentials.forEach((cred) => {
      credentials.appendChild(el('span', { text: cred }));
    });
  }

  function renderProces(c) {
    document.getElementById('procesEyebrow').textContent = c.proces.eyebrow;
    document.getElementById('procesHeading').textContent = c.proces.heading;

    const container = document.getElementById('steps');
    c.proces.steps.forEach((step) => {
      container.appendChild(
        el('div', { class: 'step' }, [
          el('p', { class: 'num', text: step.num }),
          el('h3', { text: step.title }),
          el('p', { text: step.desc })
        ])
      );
    });
  }

  function renderTestimonials(c) {
    document.getElementById('testimonialsEyebrow').textContent = c.testimonials.eyebrow;
    document.getElementById('testimonialsHeading').textContent = c.testimonials.heading;

    const container = document.getElementById('testimonials');
    c.testimonials.items.forEach((t) => {
      container.appendChild(
        el('div', { class: 'testimonial-card' }, [
          el('p', { class: 'quote', text: t.quote }),
          el('p', { class: 'role', text: t.role })
        ])
      );
    });
  }

  function renderFaq(c) {
    document.getElementById('faqEyebrow').textContent = c.faq.eyebrow;
    document.getElementById('faqHeading').textContent = c.faq.heading;

    const container = document.getElementById('faqList');
    c.faq.items.forEach((item, i) => {
      const answerId = `faq-answer-${i}`;
      const answer = el('p', { class: 'faq-answer', id: answerId, hidden: 'hidden', text: item.a });
      const glyph = el('span', { class: 'glyph', text: '+' });
      const question = el('button', {
        class: 'faq-question',
        type: 'button',
        'aria-expanded': 'false',
        'aria-controls': answerId
      }, [
        el('span', { class: 'q', text: item.q }),
        glyph
      ]);

      question.addEventListener('click', () => {
        const isOpen = question.getAttribute('aria-expanded') === 'true';
        question.setAttribute('aria-expanded', String(!isOpen));
        glyph.textContent = isOpen ? '+' : '–';
        if (isOpen) answer.setAttribute('hidden', 'hidden');
        else answer.removeAttribute('hidden');
      });

      container.appendChild(el('div', { class: 'faq-item' }, [question, answer]));
    });
  }

  function renderFooter(c) {
    document.getElementById('kontaktHeading').textContent = c.kontakt.heading;
    document.getElementById('kontaktSubtitle').textContent = c.kontakt.subtitle;

    const cta = document.getElementById('kontaktCta');
    cta.href = c.calendlyUrl;
    cta.textContent = c.kontakt.cta;

    document.getElementById('footerName').textContent = c.kontakt.name;
    document.getElementById('footerTitle').textContent = c.kontakt.title;

    const email = document.getElementById('footerEmail');
    email.href = `mailto:${c.email}`;
    email.textContent = c.email;

    const linkedin = document.getElementById('footerLinkedin');
    linkedin.href = c.kontakt.linkedinUrl;
    linkedin.textContent = c.kontakt.linkedinLabel;

    document.getElementById('footerPrivacyNote').textContent = c.kontakt.privacyNote;
    document.getElementById('footerCopyright').textContent = c.kontakt.copyright;
  }

  function renderSite(lang) {
    const c = SITE_CONTENT[lang];
    document.documentElement.lang = c.meta.lang;
    renderNav(c);
    renderHero(c);
    renderZaKoga(c);
    renderPristop(c);
    renderProgrami(c);
    renderOMeni(c);
    renderProces(c);
    renderTestimonials(c);
    renderFaq(c);
    renderFooter(c);
  }

  function setupNavToggle() {
    const toggle = document.getElementById('navToggle');
    const glyph = document.getElementById('navToggleGlyph');
    const mobileNav = document.getElementById('navMobile');

    toggle.addEventListener('click', () => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!isOpen));
      glyph.textContent = isOpen ? '☰' : '✕';
      if (isOpen) mobileNav.setAttribute('hidden', 'hidden');
      else mobileNav.removeAttribute('hidden');
    });

    mobileNav.addEventListener('click', (event) => {
      if (event.target.tagName === 'A') {
        toggle.setAttribute('aria-expanded', 'false');
        glyph.textContent = '☰';
        mobileNav.setAttribute('hidden', 'hidden');
      }
    });
  }

  function setupScrollReveal() {
    const targets = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      targets.forEach((t) => t.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    targets.forEach((t) => observer.observe(t));
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderSite('sl');
    setupNavToggle();
    setupScrollReveal();
  });
})();
