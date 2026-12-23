import Foundation

/// The network, behind a protocol so feeds can be tested without one.
public protocol HTTPClient: Sendable {
    func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

public struct URLSessionHTTPClient: HTTPClient {
    let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        return (data, http)
    }
}

/// Shares one download between identical requests made while it lives.
actor CoalescingClient: HTTPClient {
    private let base: any HTTPClient
    private var tasks: [URL: Task<(Data, HTTPURLResponse), any Error>] = [:]

    init(base: any HTTPClient) {
        self.base = base
    }

    func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        guard let url = request.url else { throw URLError(.badURL) }
        if let running = tasks[url] { return try await running.value }
        let base = self.base
        let task = Task { try await base.data(for: request) }
        tasks[url] = task
        return try await withTaskCancellationHandler {
            try await task.value
        } onCancel: {
            task.cancel()
        }
    }
}
