import {
  ApiKeyCreds,
  ClobClient,
  OrderType,
  Side,
} from "@polymarket/clob-client-v2";
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { polygon } from "viem/chains";

import type { BotConfig } from "./config.js";
import type { OrderResult, TradeOpportunity } from "./types.js";

export class Trader {
  private client: ClobClient | null = null;
  private initPromise: Promise<ClobClient> | null = null;

  constructor(private readonly config: BotConfig) {}

  /**
   * Place a BUY. `dryRun` is passed per-call so the UI can flip between paper
   * and live without restarting; the live CLOB client is created lazily the
   * first time a real order is needed.
   */
  async placeBuy(opportunity: TradeOpportunity, dryRun: boolean): Promise<OrderResult> {
    if (dryRun) {
      return {
        dryRun: true,
        tokenId: opportunity.token.tokenId,
        side: "BUY",
        price: opportunity.price,
        size: opportunity.size,
      };
    }

    const client = await this.ensureClient();

    const response = await client.createAndPostOrder(
      {
        tokenID: opportunity.token.tokenId,
        price: opportunity.price,
        side: Side.BUY,
        size: opportunity.size,
      },
      {
        tickSize: opportunity.tickSize as "0.1" | "0.01" | "0.001" | "0.0001",
        negRisk: opportunity.negRisk,
      },
      OrderType.GTC,
    );

    return {
      dryRun: false,
      tokenId: opportunity.token.tokenId,
      side: "BUY",
      price: opportunity.price,
      size: opportunity.size,
      response,
    };
  }

  /** Build (once) and return the live trading client. */
  async ensureClient(): Promise<ClobClient> {
    if (this.client) return this.client;
    if (!this.initPromise) {
      this.initPromise = createTradingClient(this.config).then((client) => {
        this.client = client;
        return client;
      });
    }
    return this.initPromise;
  }
}

async function createTradingClient(config: BotConfig): Promise<ClobClient> {
  if (!config.privateKey) {
    throw new Error("PRIVATE_KEY is required for live trading");
  }
  if (!config.funderAddress) {
    throw new Error("FUNDER_ADDRESS is required for live trading");
  }

  const account = privateKeyToAccount(config.privateKey);
  const signer = createWalletClient({
    account,
    chain: polygon,
    transport: http(),
  });

  let creds: ApiKeyCreds | undefined;
  if (config.clobApiKey && config.clobSecret && config.clobPassphrase) {
    creds = {
      key: config.clobApiKey,
      secret: config.clobSecret,
      passphrase: config.clobPassphrase,
    };
  }

  const bootstrap = new ClobClient({
    host: config.clobHost,
    chain: config.chainId,
    signer,
  });

  const apiCreds = creds ?? (await bootstrap.createOrDeriveApiKey());

  return new ClobClient({
    host: config.clobHost,
    chain: config.chainId,
    signer,
    creds: apiCreds,
    signatureType: config.signatureType,
    funderAddress: config.funderAddress,
    throwOnError: true,
  });
}
