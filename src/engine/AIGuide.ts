import { ASTEROID_BELT_INFO, type CelestialBodyData } from '../config/astroConfig';

export interface AIGuideResponse {
  answer: string;
  configured: boolean;
  notice?: string;
}

export class AIGuide {
  async checkConfigured(): Promise<boolean> {
    try {
      const res = await fetch('/api/ai-status');

      if (!res.ok) {
        return false;
      }

      const data = (await res.json()) as {
        configured?: boolean;
      };

      return data.configured === true;
    } catch {
      return false;
    }
  }

  private answerOffline(body: CelestialBodyData, question: string): string {
    const q = question.toLowerCase();

    // Check matching educational facts first
    if (q.includes('moon') || q.includes('satellite')) {
      const moonFact = body.facts.find((f) =>
        f.label.toLowerCase().includes('moon')
      );

      if (moonFact) {
        return `${body.name} has ${moonFact.value} moons. ${body.funFact}`;
      }

      if (body.id === 'moon') {
        return "Earth's Moon is about 3,474 km wide and orbits Earth at roughly 384,400 km every 27.3 days.";
      }
    }

    if (
      q.includes('size') ||
      q.includes('big') ||
      q.includes('diameter') ||
      q.includes('wide') ||
      q.includes('large') ||
      q.includes('small')
    ) {
      const diam = body.facts.find((f) =>
        f.label.toLowerCase().includes('diameter')
      );

      if (diam) {
        return `${body.name} has a diameter of ${diam.value}. ${body.funFact}`;
      }
    }

    if (
      q.includes('dist') ||
      q.includes('far') ||
      q.includes('au') ||
      q.includes('where')
    ) {
      const dist = body.facts.find((f) =>
        f.label.toLowerCase().includes('distance')
      );

      if (dist) {
        return `${body.name} is ${dist.value.toLowerCase()} away. ${body.funFact}`;
      }
    }

    if (
      q.includes('orbit') ||
      q.includes('year') ||
      q.includes('long')
    ) {
      const orb = body.facts.find((f) =>
        f.label.toLowerCase().includes('orbital')
      );

      if (orb) {
        return `One orbit around ${body.id === 'moon' ? 'Earth' : 'the Sun'} for ${body.name} takes ${orb.value}.`;
      }
    }

    if (
      q.includes('day') ||
      q.includes('spin') ||
      q.includes('rotat') ||
      q.includes('retrograde')
    ) {
      const rot = body.facts.find((f) =>
        f.label.toLowerCase().includes('rotation')
      );

      if (rot) {
        return `${body.name}'s rotation period is ${rot.value}.`;
      }
    }

    if (
      q.includes('temp') ||
      q.includes('hot') ||
      q.includes('cold') ||
      q.includes('weather') ||
      q.includes('wind')
    ) {
      const temp = body.facts.find((f) =>
        f.label.toLowerCase().includes('temperature')
      );

      if (temp) {
        return `${body.name}'s surface temperature is ${temp.value}. ${body.funFact}`;
      }

      return `${body.name}: ${body.funFact}`;
    }

    if (q.includes('tilt') || q.includes('side')) {
      const tilt = body.facts.find((f) =>
        f.label.toLowerCase().includes('tilt')
      );

      if (tilt) {
        return `${body.name} has an axial tilt of ${tilt.value}.`;
      }
    }

    if (q.includes('asteroid')) {
      return `${ASTEROID_BELT_INFO.location} ${ASTEROID_BELT_INFO.fact}`;
    }

    // Default educational summary from built-in facts
    const summaryFacts = body.facts
      .slice(0, 3)
      .map((f) => `${f.label}: ${f.value}`)
      .join(' · ');

    return `${body.description} (${summaryFacts}). ${body.funFact}`;
  }

  async ask(
    body: CelestialBodyData,
    question: string
  ): Promise<AIGuideResponse> {
    const factsContext = [
      ...body.facts.map((f) => `${f.label}: ${f.value}`),
      `Highlight: ${body.funFact}`,
    ].join('\n');

    try {
      const res = await fetch('/api/ask-planet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          planetName: body.name,
          question,
          factsContext,
        }),
      });

      if (!res.ok) {
        let notice = 'AI guide temporarily unavailable';

        if (res.status === 429) {
          notice = 'Too many requests. Please try again later';
        } else if (res.status === 400) {
          notice = 'The AI guide could not process this question';
        }

        return {
          configured: false,
          notice,
          answer: this.answerOffline(body, question),
        };
      }

      const data = (await res.json()) as {
        configured?: boolean;
        answer?: string | null;
        message?: string;
      };

      if (!data.configured) {
        return {
          configured: false,
          notice: 'AI guide not configured',
          answer: this.answerOffline(body, question),
        };
      }

      if (!data.answer?.trim()) {
        return {
          configured: false,
          notice: 'The AI guide returned an empty response',
          answer: this.answerOffline(body, question),
        };
      }

      return {
        configured: true,
        answer: data.answer,
      };
    } catch {
      return {
        configured: false,
        notice: 'Unable to connect to the AI guide',
        answer: this.answerOffline(body, question),
      };
    }
  }
}